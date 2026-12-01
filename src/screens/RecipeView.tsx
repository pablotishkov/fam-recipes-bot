import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Ingredient, Product, Recipe } from '../types';
import { ingredientGrams, rescaleIngredients, sumKbju } from '../lib/nutrition';
import { cleanInt } from '../lib/numbers';
import { KbjuBar } from '../components/KbjuBar';
import { AmountInput } from '../components/AmountInput';
import { BackButton } from '../components/BackButton';
import { getCategories } from '../lib/store';

interface Props {
  recipe: Recipe;
  products: Product[];
  onEdit: () => void;
  onDelete: () => void;
  onBack: () => void;
}

export function RecipeView({ recipe, products, onEdit, onDelete, onBack }: Props) {
  const category = recipe.categoryId
    ? getCategories().find((c) => c.id === recipe.categoryId)
    : undefined;
  const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Базовые (как сохранено) — от них считается масштабирование.
  const base = useMemo<Ingredient[]>(() => recipe.ingredients, [recipe.ingredients]);
  const [display, setDisplay] = useState<Ingredient[]>(base);
  const [isScaled, setIsScaled] = useState(false);
  // Режим КБЖУ: 'total' — весь объём блюда, 'per100' — на 100 г,
  // 'perServing' — на одну порцию.
  const [kbjuMode, setKbjuMode] = useState<'total' | 'per100' | 'perServing'>('total');

  // Исходное количество порций (как сохранено). undefined = не задано.
  const baseServings = recipe.servings && recipe.servings > 0 ? recipe.servings : undefined;
  // Текущее количество порций и строка ввода (порции редактируются на месте).
  const [servings, setServings] = useState<number | undefined>(baseServings);
  const [servingsStr, setServingsStr] = useState(baseServings ? String(baseServings) : '');

  // Заголовок рецепта: крупный под хэдером, а при скролле под хэдер проявляется
  // маленький заголовок в самом хэдере (с фейдом).
  const headerRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const smallTitleRef = useRef<HTMLHeadingElement>(null);
  const [showHeaderTitle, setShowHeaderTitle] = useState(false);
  // Фейд применяем только когда название реально вылезает за отведённую ширину
  // (перекрывает область кнопок). Короткие названия видны целиком, без маски.
  const [needsFade, setNeedsFade] = useState(false);
  useLayoutEffect(() => {
    const el = smallTitleRef.current;
    if (!el) return;
    setNeedsFade(el.scrollWidth > el.clientWidth + 1);
  }, [recipe.title]);
  useEffect(() => {
    const onScroll = () => {
      const header = headerRef.current;
      const title = titleRef.current;
      if (!header || !title) return;
      // Крупный тайтл «ушёл» под хэдер, когда его нижняя граница выше нижней
      // границы хэдера.
      setShowHeaderTitle(title.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const total = useMemo(() => sumKbju(display, productsById), [display, productsById]);

  // Общий вес блюда в граммах из массы всех ингредиентов.
  const totalWeight = useMemo(() => {
    let w = 0;
    for (const ing of display) w += ingredientGrams(ing, productsById.get(ing.productId));
    return w;
  }, [display, productsById]);

  // Вес одной порции в граммах (общий вес ÷ количество порций).
  const servingGrams =
    servings && totalWeight > 0 ? Math.round(totalWeight / servings) : 0;

  // КБЖУ в текущем режиме: на весь объём, на 100 г или на одну порцию.
  const shownKbju = useMemo(() => {
    if (kbjuMode === 'per100' && totalWeight > 0) {
      const mult = 100 / totalWeight;
      return {
        calories: total.calories * mult,
        protein: total.protein * mult,
        fat: total.fat * mult,
        carbs: total.carbs * mult,
      };
    }
    if (kbjuMode === 'perServing' && servings) {
      // КБЖУ одной порции = КБЖУ всего блюда ÷ число порций.
      const mult = 1 / servings;
      return {
        calories: total.calories * mult,
        protein: total.protein * mult,
        fat: total.fat * mult,
        carbs: total.carbs * mult,
      };
    }
    return total;
  }, [kbjuMode, totalWeight, total, servings]);

  function changeAmount(id: string, newAmount: number) {
    if (!isFinite(newAmount) || newAmount <= 0) return;
    const { ingredients, factor } = rescaleIngredients(base, id, newAmount);
    setDisplay(ingredients);
    setIsScaled(Math.abs(factor - 1) > 0.0001);
  }

  // Изменение количества порций: пересчитываем граммовки пропорционально от
  // исходного рецепта (base на baseServings порций).
  function changeServings(next: number) {
    if (!baseServings || !isFinite(next) || next <= 0) return;
    const factor = next / baseServings;
    setDisplay(
      base.map((i) => ({ ...i, amount: Math.round(i.amount * factor * 100) / 100 })),
    );
    setIsScaled(Math.abs(factor - 1) > 0.0001);
    setServings(next);
  }

  function reset() {
    setDisplay(base);
    setIsScaled(false);
    setServings(baseServings);
    setServingsStr(baseServings ? String(baseServings) : '');
  }

  return (
    <div>
      <div className="topbar" ref={headerRef}>
        <BackButton onClick={onBack} />
        <h1
          ref={smallTitleRef}
          style={{
            position: 'absolute',
            left: 48,
            right: 96,
            margin: 0,
            fontSize: 17,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            // Плавное появление/исчезновение при скролле.
            opacity: showHeaderTitle ? 1 : 0,
            transition: 'opacity 0.25s ease',
            pointerEvents: 'none',
            // Фейд справа только если название длинное и перекрывает кнопки;
            // короткое название видно целиком, без маски.
            WebkitMaskImage: needsFade
              ? 'linear-gradient(to right, black 60%, transparent 100%)'
              : 'none',
            maskImage: needsFade
              ? 'linear-gradient(to right, black 60%, transparent 100%)'
              : 'none',
          }}
        >
          {recipe.title}
        </h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={onEdit}>
            ✏️
          </button>
          <button className="btn btn-sm btn-danger" onClick={onDelete}>
            🗑
          </button>
        </div>
      </div>

      <h1 ref={titleRef} style={{ fontSize: 22 }}>
        {recipe.title}
      </h1>

      {category && (
        <span className="chip view-category" title={`Категория: ${category.name}`}>
          {category.name}
        </span>
      )}

      {recipe.photoUrl && (
        <img
          src={recipe.photoUrl}
          alt={recipe.title}
          style={{ width: '100%', maxHeight: 300, objectFit: 'contain', background: 'var(--surface-2)', borderRadius: 14, marginBottom: 12 }}
        />
      )}

      <div className="section-title" style={{ marginTop: 0 }}>Ингредиенты</div>
      {baseServings != null && (
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}
        >
          <span style={{ fontWeight: 600, flex: 1, minWidth: 0 }}>
            Количество порций
          </span>
          <input
            className="input"
            inputMode="numeric"
            value={servingsStr}
            onChange={(e) => {
              const v = cleanInt(e.target.value);
              setServingsStr(v);
              if (v) changeServings(Math.max(1, parseInt(v, 10)));
            }}
            style={{ width: 84, textAlign: 'center' }}
            title="Измените количество порций — граммовки пересчитаются"
          />
          {/* Правый запас под колонку единиц, чтобы поле ввода стояло на том же
              уровне, что и поля ввода ингредиентов. */}
          <span style={{ width: 60, flexShrink: 0 }} />
        </div>
      )}
      <p className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
        Измените количество любого ингредиента — остальные пересчитаются
        пропорционально.
      </p>

      {display.map((ing) => {
        const product = productsById.get(ing.productId);
        return (
          <div
            key={ing.id}
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}
          >
            <span style={{ fontWeight: 600, flex: 1, minWidth: 0 }}>
              {product?.name ?? ing.productName}
            </span>
            <AmountInput
              className="input"
              value={ing.amount}
              onChange={(n) => changeAmount(ing.id, n)}
              style={{ width: 84, textAlign: 'center' }}
              title="Измените количество, чтобы пересчитать пропорции всего блюда"
            />
            <span style={{ width: 60, color: 'var(--text-2)' }}>{ing.unit}</span>
          </div>
        );
      })}

      <div className="section-title">КБЖУ блюда</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button
          className={`chip${kbjuMode === 'total' ? ' chip-active' : ''}`}
          onClick={() => setKbjuMode('total')}
        >
          на {Math.round(totalWeight)}г
        </button>
        <button
          className={`chip${kbjuMode === 'per100' ? ' chip-active' : ''}`}
          onClick={() => setKbjuMode('per100')}
          disabled={totalWeight <= 0}
          style={totalWeight <= 0 ? { opacity: 0.5, cursor: 'default' } : undefined}
        >
          на 100г
        </button>
        {servings && (
          <button
            className={`chip${kbjuMode === 'perServing' ? ' chip-active' : ''}`}
            onClick={() => setKbjuMode('perServing')}
            disabled={totalWeight <= 0}
            style={totalWeight <= 0 ? { opacity: 0.5, cursor: 'default' } : undefined}
          >
            на {servingGrams}г (1 порция)
          </button>
        )}
      </div>
      <KbjuBar total={shownKbju} />

      {isScaled && (
        <button className="btn btn-sm" onClick={reset}>
          Вернуть исходные пропорции
        </button>
      )}

      {recipe.description && (
        <>
          <div className="section-title">Описание</div>
          <p style={{ whiteSpace: 'pre-wrap' }}>{recipe.description}</p>
        </>
      )}

      {(recipe.steps?.length ?? 0) > 0 && (
        <>
          <div className="section-title" style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            Приготовление
            {recipe.cookTimeMinutes != null && (
              <span className="muted" style={{ fontSize: 13 }}>
                🕐 {recipe.cookTimeMinutes} мин
              </span>
            )}
          </div>
          {recipe.steps!.map((step, i) => (
            <div key={step.id} className="card" style={{ marginBottom: 10, padding: 12 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <div
                  style={{
                    flexShrink: 0,
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: 'var(--primary)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                  }}
                >
                  {i + 1}
                </div>
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{step.text}</p>
                  {step.photoUrl && (
                    <img
                      src={step.photoUrl}
                      alt={`Шаг ${i + 1}`}
                      style={{
                        width: '100%',
                        maxHeight: 260,
                        objectFit: 'contain',
                        background: 'var(--surface-2)',
                        borderRadius: 10,
                        marginTop: 10,
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}