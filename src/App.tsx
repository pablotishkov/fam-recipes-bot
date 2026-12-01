import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FamilyMember, Product, Recipe, SessionUser } from './types';
import {
  currentColorScheme,
  displayName,
  getTelegramUser,
  initTelegram,
} from './lib/telegram';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { authenticateWithTelegram, signOutFromSupabase, type FamilyAction } from './lib/auth';
import { deleteRecipe, getCategories, getFamily, getFamilyMembers, getProducts, getRecipes, getUser, leaveFamily, pullFromSupabase, pushLegacyToSupabase, saveRecipe, updateFamilyName } from './lib/store';
import { copyRecipePhotoUrl } from './lib/photos';
import { uid } from './lib/constants';
import { Onboarding } from './screens/Onboarding';
import { FamilySetup } from './screens/FamilySetup';
import { ListScreen } from './screens/ListScreen';
import { RecipeForm } from './screens/RecipeForm';
import { RecipeView } from './screens/RecipeView';
import { ProductsScreen } from './screens/ProductsScreen';
import { FamilyScreen } from './screens/FamilyScreen';
import { PersonalizationScreen } from './screens/PersonalizationScreen';
import { applyAccent, getAccent, getLastAccent, syncLastAccent } from './lib/prefs';

type View =
  | { name: 'onboarding' }
  | { name: 'family-setup' }
  | { name: 'list' }
  | { name: 'form'; recipeId?: string; from?: 'list' | 'view'; defaultCategoryId?: string }
  | { name: 'view'; recipeId: string }
  | { name: 'products' }
  | { name: 'family' }
  | { name: 'personalization' };

/** Промежуточные экраны аутентификации. */
function AuthLoading() {
  return (
    <div className="auth-loading">
      <div className="auth-loading-title">Авторизация…</div>
      <div className="auth-loading-spinner" role="status" aria-label="Загрузка" />
    </div>
  );
}

function AuthError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="center">
      <h1>Семейные рецепты 🍳</h1>
      <p style={{ color: 'var(--danger)', textAlign: 'center' }}>{message}</p>
      <button className="btn btn-primary btn-block" onClick={onRetry}>
        Попробовать снова
      </button>
    </div>
  );
}

/**
 * Уникальное название копии рецепта: «… (копия)», при совпадении — «… (копия 2)»,
 * «… (копия 3)» и т.д., пока не встретится свободное.
 */
function uniqueCopyTitle(sourceTitle: string, recipes: Recipe[]): string {
  const titles = new Set(recipes.map((r) => r.title));
  const base = `${sourceTitle} (копия)`;
  if (!titles.has(base)) return base;
  let n = 2;
  while (titles.has(`${sourceTitle} (копия ${n})`)) n++;
  return `${sourceTitle} (копия ${n})`;
}

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(() => getUser());
  const [view, setView] = useState<View>(() =>
    getUser() ? { name: 'list' } : { name: 'onboarding' },
  );
  const [authState, setAuthState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [authError, setAuthError] = useState('');
  const [recipes, setRecipes] = useState<Recipe[]>(() => getRecipes());
  const [products, setProducts] = useState<Product[]>(() => getProducts());
  // Участники семьи для экрана «Настройки семьи» (в демо-режиме — только текущий).
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  // Поиск и фильтр категорий на главном экране (закреплены в шапке).
  const [listQuery, setListQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'none' | string>('none');

  // Скролл окна общий для всех экранов, поэтому позиции «склеиваются».
  // Сохраняем позицию списка при уходе с него и восстанавливаем при возврате;
  // любой другой экран всегда открывается с верха.
  const prevViewRef = useRef(view);
  const listScrollRef = useRef(0);
  useLayoutEffect(() => {
    const prev = prevViewRef.current;
    // Уходим со списка — сохраняем его позицию (scrollY ещё не изменился).
    if (prev.name === 'list' && view.name !== 'list') {
      listScrollRef.current = window.scrollY;
    }
    prevViewRef.current = view;

    if (view.name === 'list') {
      window.scrollTo(0, listScrollRef.current);
    } else {
      window.scrollTo(0, 0);
    }
  }, [view]);

  // Применяем персональный акцентный цвет пользователя при входе/смене.
  useEffect(() => {
    if (user) applyAccent(getAccent(user.id), currentColorScheme());
  }, [user]);

  /**
   * После входа (Supabase-режим): выгружаем существующие локальные данные в БД
   * (идемпотентно) и подтягиваем свежие данные семьи в кэш + состояние.
   */
  const loadFamilyData = useCallback(async (u: SessionUser) => {
    if (!isSupabaseConfigured || !u.familyId) return;
    try {
      await pushLegacyToSupabase(u.familyId, u.id);
      const data = await pullFromSupabase(u.familyId);
      setRecipes(data.recipes);
      setProducts(data.products);
    } catch (e) {
      console.error('Синхронизация семьи', e);
      let detail = e instanceof Error ? e.message : String(e);
      // Подробная диагностика RLS/авторизации: авторизована ли сессия и
      // совпадает ли family_id фронтенда с профилем в БД.
      try {
        const { data: au } = await supabase!.auth.getUser();
        const authed = Boolean(au?.user);
        const { data: prof } = await supabase!
          .from('profiles')
          .select('id, family_id, name')
          .eq('id', u.id)
          .maybeSingle();
        detail += `\n\nСессия авторизована: ${authed}`;
        detail += `\nuser.id: ${u.id}`;
        detail += `\nuser.familyId (фронт): ${u.familyId}`;
        detail += `\nпрофиль в БД: ${JSON.stringify(prof)}`;
      } catch (e2) {
        detail += `\n(ошибка диагностики: ${(e2 as Error).message})`;
      }
      // Показываем причину — иначе пользователь не видит, что локальные
      // данные не выгрузились в облако.
      window.alert(`Не удалось выгрузить локальные данные в облако:\n${detail}`);
    }
  }, []);

  useEffect(() => {
    initTelegram();
    document.documentElement.setAttribute('data-theme', currentColorScheme());
    // Применяем последний заданный акцент сразу, чтобы экран входа (лоадер)
    // был сразу нужного цвета, пока userId ещё неизвестен. Если есть
    // закэшированный пользователь — синхронизируем lastAccent с его акцентом
    // и применяем именно его цвет (лоадер входа = цвет этого пользователя).
    applyAccent(getLastAccent(), currentColorScheme());
    const u = getUser();
    if (u) {
      syncLastAccent(u.id);
      applyAccent(getAccent(u.id), currentColorScheme());
    }

    // В Supabase-режиме входим через Telegram при старте.
    if (isSupabaseConfigured) {
      setAuthState('loading');
      authenticateWithTelegram()
        .then((u) => {
          if (u) {
            setUser(u);
            // Синхронизируем lastAccent с акцентом вошедшего пользователя —
            // лоадер входа при следующем открытии будет в его цвете.
            syncLastAccent(u.id);
            setView(u.familyId ? { name: 'list' } : { name: 'family-setup' });
            loadFamilyData(u);
          }
          setAuthState('idle');
        })
        .catch((e: Error) => {
          setAuthError(e.message);
          setAuthState('error');
        });
    }
  }, [loadFamilyData]);

  // Обновление при возврате в приложение: подтягиваем изменения других членов семьи.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && user?.familyId) {
        pullFromSupabase(user.familyId)
          .then((d) => {
            setRecipes(d.recipes);
            setProducts(d.products);
          })
          .catch((e) => console.error('Обновление данных семьи', e));
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [user?.familyId]);

  // Realtime: живые обновления рецептов и продуктов, пока приложение открыто.
  // RLS-фильтр отдаёт только свою семью; дебаунс схлопывает пачки событий
  // (например, каскадную перезапись ингредиентов/шагов) в один pull.
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || !user?.familyId) return;
    const familyId = user.familyId;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedulePull = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        pullFromSupabase(familyId)
          .then((d) => {
            setRecipes(d.recipes);
            setProducts(d.products);
          })
          .catch((e) => console.error('Realtime-обновление', e));
      }, 400);
    };

    const recipesChannel = client
      .channel(`recipes-${familyId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'recipes', filter: `family_id=eq.${familyId}` },
        schedulePull,
      )
      .subscribe();

    const productsChannel = client
      .channel(`products-${familyId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, schedulePull)
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      client.removeChannel(recipesChannel);
      client.removeChannel(productsChannel);
    };
  }, [user?.familyId]);

  // Участники семьи: подгружаем при каждом открытии экрана «Настройки семьи».
  // В Supabase-режиме — из profiles по family_id; в демо — только текущий
  // пользователь (профилей в БД нет).
  useEffect(() => {
    if (view.name !== 'family' || !user?.familyId) return;
    let active = true;
    if (isSupabaseConfigured) {
      getFamilyMembers(user.familyId).then((m) => active && setFamilyMembers(m));
    } else {
      setFamilyMembers([{ id: user.id, name: user.name }]);
    }
    return () => {
      active = false;
    };
  }, [view.name, user?.familyId, user?.id, user?.name]);

  const retryAuth = useCallback(() => {
    setAuthState('loading');
    setAuthError('');
    authenticateWithTelegram()
      .then((u) => {
        if (u) {
          setUser(u);
          syncLastAccent(u.id);
          setView(u.familyId ? { name: 'list' } : { name: 'family-setup' });
          loadFamilyData(u);
        }
        setAuthState('idle');
      })
      .catch((e: Error) => {
        setAuthError(e.message);
        setAuthState('error');
      });
  }, [loadFamilyData]);

  // Создание семьи или вступление по коду (Supabase-режим).
  const handleFamilySetup = useCallback(
    async (action: FamilyAction) => {
      const u = await authenticateWithTelegram(action);
      if (u) {
        setUser(u);
        syncLastAccent(u.id);
        setView(u.familyId ? { name: 'list' } : { name: 'family-setup' });
        loadFamilyData(u);
      }
    },
    [loadFamilyData],
  );

  // В Supabase-режиме семья живёт в БД и приходит в SessionUser (имя + код);
  // в демо-режиме — из localStorage.
  const family = user?.familyId
    ? isSupabaseConfigured
      ? {
          id: user.familyId,
          name: user.familyName || 'Моя семья',
          inviteCode: user.inviteCode || '',
          createdAt: 0,
        }
      : getFamily(user.familyId) ?? null
    : null;

  const openList = useCallback(() => {
    // Перечитываем кэш из localStorage: так сразу отражаются изменения,
    // сделанные через store (например, удаление категории сняло её с рецептов).
    setRecipes(getRecipes());
    setView({ name: 'list' });
  }, []);

  const handleOnboardingDone = useCallback(
    (u: SessionUser) => {
      setUser(u);
      openList();
    },
    [openList],
  );

  const handleSave = useCallback(
    (recipe: Recipe) => {
      saveRecipe(recipe);
      // Сразу кладём рецепт в состояние, чтобы страница рецепта (view) нашла
      // его без перезагрузки. Раньше новый рецепт не попадал в стейт и
      // открывался пустой экран.
      setRecipes((prev) => {
        const idx = prev.findIndex((r) => r.id === recipe.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = recipe;
          return next;
        }
        return [recipe, ...prev];
      });
      setView({ name: 'view', recipeId: recipe.id });
    },
    [],
  );

  const handleDelete = useCallback(
    (id: string) => {
      if (!window.confirm('Удалить рецепт?')) return;
      deleteRecipe(id);
      setRecipes((prev) => prev.filter((r) => r.id !== id));
      openList();
    },
    [openList],
  );

  // Дублирование рецепта: полная копия с новым id. Фото (и фото шагов) в
  // облачном режиме копируются в собственные файлы, чтобы копия была
  // независима от оригинала. Созданная копия сразу попадает в список.
  const handleDuplicate = useCallback(
    async (source: Recipe) => {
      const now = Date.now();
      let photoUrl = source.photoUrl;
      let steps = (source.steps ?? []).map((s) => ({ ...s, id: uid() }));
      if (isSupabaseConfigured && user?.familyId) {
        try {
          photoUrl = await copyRecipePhotoUrl(source.photoUrl, user.familyId);
          for (const s of steps) {
            s.photoUrl = await copyRecipePhotoUrl(s.photoUrl, user.familyId);
          }
        } catch (e) {
          console.error('copy recipe photos', e);
          // Копия создаётся даже если фото не скопировалось — без фото.
          photoUrl = undefined;
          steps = steps.map((s) => ({ ...s, photoUrl: undefined }));
          window.alert('Не удалось скопировать фото, копия создана без него.');
        }
      }
      const copy: Recipe = {
        ...source,
        id: uid(),
        title: uniqueCopyTitle(source.title, recipes),
        photoUrl,
        steps,
        ingredients: source.ingredients.map((i) => ({ ...i, id: uid() })),
        createdAt: now,
        updatedAt: now,
        createdBy: user?.id ?? source.createdBy,
      };
      saveRecipe(copy);
      // Перечитываем отсортированный по алфавиту кэш, чтобы копия встала
      // сразу под оригиналом, а не наверх списка (fuzzyFilter не сортирует).
      setRecipes(getRecipes());
    },
    [recipes, user],
  );

  const handleLeave = useCallback(() => {
    if (isSupabaseConfigured) {
      // В Supabase-режиме отвязываем профиль от семьи (RLS позволяет менять свой),
      // выходим из сессии и перезаходим — тогда вернёмся на экран создания/входа.
      const uid = user?.id;
      const p = uid
        ? supabase?.from('profiles').update({ family_id: null }).eq('id', uid)
        : Promise.resolve();
      (p ?? Promise.resolve())
        .then(() => signOutFromSupabase())
        .then(() => {
          leaveFamily();
          window.location.reload();
        });
      return;
    }
    leaveFamily();
    setUser(null);
    setView({ name: 'onboarding' });
  }, [user]);

  const handleRename = useCallback(
    (name: string) => {
      if (!user?.familyId) return;
      if (isSupabaseConfigured) {
        supabase
          ?.from('families')
          .update({ name })
          .eq('id', user.familyId)
          .then(() => {
            setUser({ ...user, familyName: name });
          });
      } else {
        updateFamilyName(user.familyId, name);
      }
    },
    [user],
  );

  if (authState === 'loading') {
    return <AuthLoading />;
  }
  if (authState === 'error') {
    return <AuthError message={authError} onRetry={retryAuth} />;
  }

  if (view.name === 'family-setup') {
    return <FamilySetup onSubmit={handleFamilySetup} />;
  }

  if (view.name === 'onboarding' || !user) {
    const tg = getTelegramUser();
    const defaultName = displayName(tg?.first_name, tg?.last_name, tg?.username);
    return <Onboarding defaultName={defaultName} onDone={handleOnboardingDone} />;
  }

  if (view.name === 'products') {
    return <ProductsScreen familyId={user.familyId} onBack={openList} />;
  }

  if (view.name === 'family') {
    // Если семьи нет (не должно происходить) — показываем список.
    if (family)
      return (
        <FamilyScreen
          family={family}
          members={familyMembers}
          onBack={openList}
          onLeave={handleLeave}
          onRename={handleRename}
          onOpenPersonalization={() => setView({ name: 'personalization' })}
        />
      );
  }

  if (view.name === 'personalization') {
    return <PersonalizationScreen user={user} onBack={() => setView({ name: 'family' })} />;
  }

  if (view.name === 'form') {
    const initial = view.recipeId
      ? recipes.find((r) => r.id === view.recipeId)
      : undefined;
    return (
      <RecipeForm
        initial={initial}
        user={user}
        defaultCategoryId={view.defaultCategoryId}
        onSave={handleSave}
        onCancel={
          view.from === 'view' && view.recipeId
            ? () => setView({ name: 'view', recipeId: view.recipeId! })
            : openList
        }
      />
    );
  }

  if (view.name === 'view') {
    const recipe = recipes.find((r) => r.id === view.recipeId);
    if (!recipe) {
      return (
        <ListScreen
          recipes={[]}
          query=""
          categoryFilter="none"
          onOpen={() => {}}
          onLongPress={() => {}}
          onAdd={() => {}}
          onManageProducts={() => {}}
        />
      );
    }
    return (
      <RecipeView
        recipe={recipe}
        products={products}
        onEdit={() => setView({ name: 'form', recipeId: recipe.id, from: 'view' })}
        onDelete={() => handleDelete(recipe.id)}
        onBack={openList}
      />
    );
  }

  const categories = getCategories();
  return (
    <div className="app">
      {/* Единый sticky-блок: топбар + поиск + чипсы держатся вместе, без люфта. */}
      <div style={{ position: 'sticky', top: 0, zIndex: 20, background: 'var(--bg)' }}>
        <div className="topbar" style={{ position: 'static' }}>
          <h1>Рецепты</h1>
          <button
            className="btn btn-sm"
            onClick={() => setView({ name: 'family' })}
            title="Настройки семьи"
          >
            {family ? `Семья ${family.name}` : 'Семья'}
          </button>
        </div>
        <input
          className="search"
          placeholder="Поиск по названию…"
          value={listQuery}
          onChange={(e) => setListQuery(e.target.value)}
        />
        {categories.length > 0 && (
          <div className="chips">
            <button
              className={`chip${categoryFilter === 'none' ? ' chip-active' : ''}`}
              onClick={() => setCategoryFilter('none')}
            >
              Общие
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                className={`chip${categoryFilter === c.id ? ' chip-active' : ''}`}
                onClick={() => setCategoryFilter(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <ListScreen
        recipes={recipes}
        query={listQuery}
        categoryFilter={categoryFilter}
        onOpen={(r) => {
          // Не сбрасываем поиск и фильтр категории — возврат со страницы рецепта
          // должен попадать на ту же чипсу и тот же поиск, где были.
          setView({ name: 'view', recipeId: r.id });
        }}
        onLongPress={(r) => {
          // Нативное подтверждение, как при удалении рецепта.
          if (window.confirm(`Дублировать рецепт «${r.title}»?`)) {
            handleDuplicate(r);
          }
        }}
        onAdd={() => {
          // Новая категория рецепта берётся из активной чипсы: «Общие»
          // ('none'/'all') → без категории, иначе id выбранной категории.
          const presetCategory =
            categoryFilter === 'none' || categoryFilter === 'all' ? '' : categoryFilter;
          setListQuery('');
          setCategoryFilter('none');
          setView({ name: 'form', from: 'list', defaultCategoryId: presetCategory });
        }}
        onManageProducts={() => {
          setListQuery('');
          setCategoryFilter('none');
          setView({ name: 'products' });
        }}
      />
    </div>
  );
}