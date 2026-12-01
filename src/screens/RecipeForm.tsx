import { useMemo, useState } from 'react';
import type { Ingredient, Recipe, RecipeStep, SessionUser } from '../types';
import { addProduct, getCategories, getProducts } from '../lib/store';
import { uid } from '../lib/constants';
import { cleanInt } from '../lib/numbers';
import { ingredientsEqual, stepsEqual } from '../lib/compare';
import { formatAmount, sumKbju } from '../lib/nutrition';
import { uploadRecipePhoto } from '../lib/photos';
import { KbjuBar } from '../components/KbjuBar';
import { PhotoField } from '../components/PhotoField';
import { StepsEditor } from '../components/StepsEditor';
import { BackButton } from '../components/BackButton';
import { CategoryPicker } from '../components/CategoryPicker';
import { IngredientEditScreen } from './IngredientEditScreen';

interface Props {
  initial?: Recipe;
  user: SessionUser;
  /** Категория, предзаполняемая при создании нового рецепта ('' = «Общие»).
   *  Игнорируется при редактировании (initial задан). */
  defaultCategoryId?: string;
  onSave: (recipe: Recipe) => void;
  onCancel: () => void;
}

interface RecipeScalars {
  title: string;
  description: string;
  cookTimeMinutes?: number;
  servings?: number;
  photoUrl?: string;
  categoryId?: string;
}

/** Нормализованный слепок скалярных полей рецепта (без id/служебных полей,
 *  без ингредиентов/шагов — те сравниваются отдельно, по идентичности строк). */
function scalarContentOf(r: RecipeScalars): string {
  return JSON.stringify({
    title: r.title.trim(),
    description: r.description.trim(),
    cookTimeMinutes: r.cookTimeMinutes,
    servings: r.servings,
    photoUrl: r.photoUrl,
    categoryId: r.categoryId,
  });
}

/** Пустой ингредиент, который по умолчанию присутствует в новом рецепте. */
function emptyIngredient(): Ingredient {
  return { id: uid(), productId: '', productName: '', amount: 0, unit: 'г' };
}

export function RecipeForm({ initial, user, defaultCategoryId, onSave, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [cookTime, setCookTime] = useState<string>(
    initial?.cookTimeMinutes != null ? String(initial.cookTimeMinutes) : '',
  );
  const [servings, setServings] = useState<string>(
    initial?.servings != null ? String(initial.servings) : '',
  );
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(initial?.photoUrl);
  const [categoryId, setCategoryId] = useState<string>(
    initial?.categoryId ?? defaultCategoryId ?? '',
  );
  // Для нового рецепта сразу держим один пустой ингредиент — «базовый» блок:
  // он показывается на экране ингредиентов без лишнего нажатия. В рецепт
  // попадает только заполненное: пустые строки убираются при выходе с экрана
  // ингредиентов и изменением не считаются.
  const [ingredients, setIngredients] = useState<Ingredient[]>(
    () => initial?.ingredients ?? [emptyIngredient()],
  );
  const [steps, setSteps] = useState<RecipeStep[]>(initial?.steps ?? []);
  // Открыт ли отдельный экран редактирования ингредиентов.
  const [showIngredients, setShowIngredients] = useState(false);

  // Есть ли реальные изменения — управляет видимостью кнопки «Сохранить».
  // Шаги сравниваются по идентичности (включая пустые): добавленный шаг — уже
  // изменение (шаги редактируются инлайн, без отдельного экрана). Ингредиенты
  // сравниваются по заполненным: пустые строки убираются при выходе с экрана
  // ингредиентов и изменением не считаются.
  const dirty = useMemo(() => {
    if (initial) {
      const scalars: RecipeScalars = {
        title,
        description,
        cookTimeMinutes: cookTime ? Math.max(0, parseInt(cookTime, 10)) : undefined,
        servings: servings ? Math.max(1, parseInt(servings, 10)) : undefined,
        photoUrl,
        categoryId: categoryId || undefined,
      };
      return (
        scalarContentOf(scalars) !== scalarContentOf(initial) ||
        !ingredientsEqual(
          ingredients.filter((i) => i.productName.trim()),
          initial.ingredients.filter((i) => i.productName.trim()),
        ) ||
        !stepsEqual(steps, initial.steps ?? [])
      );
    }
    return (
      title.trim() !== '' ||
      description.trim() !== '' ||
      cookTime !== '' ||
      servings !== '' ||
      photoUrl != null ||
      categoryId !== (defaultCategoryId ?? '') ||
      ingredients.some((i) => i.productName.trim()) ||
      !stepsEqual(steps, [])
    );
  }, [
    initial, title, description, cookTime, servings, photoUrl, categoryId,
    ingredients, steps, defaultCategoryId,
  ]);

  const products = getProducts();
  const categories = getCategories();
  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );
  const total = useMemo(() => sumKbju(ingredients, productsById), [ingredients, productsById]);
  // Ингредиенты без пустых строк (для простого списка под заголовком).
  const visibleIngredients = ingredients.filter((i) => i.productName.trim());

  if (showIngredients) {
    return (
      <IngredientEditScreen
        ingredients={ingredients}
        products={products}
        onChange={setIngredients}
        onAddProduct={(p) => addProduct(p, user.familyId)}
        onBack={() => setShowIngredients(false)}
      />
    );
  }

  function handleSave() {
    if (!title.trim()) return;
    const now = Date.now();
    const recipe: Recipe = {
      id: initial?.id ?? uid(),
      title: title.trim(),
      description: description.trim(),
      cookTimeMinutes: cookTime ? Math.max(0, parseInt(cookTime, 10)) : undefined,
      servings: servings ? Math.max(1, parseInt(servings, 10)) : undefined,
      photoUrl,
      categoryId: categoryId || undefined,
      ingredients: ingredients.filter((i) => i.productName.trim()),
      steps: steps.filter((s) => s.text.trim()),
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
      familyId: user.familyId,
      createdBy: initial?.createdBy ?? user.id,
    };
    onSave(recipe);
  }

  return (
    <div style={{ paddingBottom: 20 }}>
      <div className="topbar">
        <BackButton onClick={onCancel} />
        <h1 style={{ flex: 1, textAlign: 'left', margin: 0, fontSize: 17 }}>
          {initial ? 'Редактировать' : 'Новый рецепт'}
        </h1>
        {/* Кнопка всегда в DOM, чтобы заголовок не смещался, когда изменений нет
            (visibility: hidden сохраняет занимаемое место). */}
        <button
          className="btn btn-sm btn-primary"
          onClick={handleSave}
          style={{ visibility: dirty ? 'visible' : 'hidden' }}
        >
          Сохранить
        </button>
      </div>

      <div className="field">
        <label>Название</label>
        <input
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Например, Сырники"
        />
      </div>

      {categories.length > 0 && (
        <div className="field">
          <label>Категория</label>
          <CategoryPicker
            value={categoryId}
            categories={categories}
            onChange={setCategoryId}
          />
        </div>
      )}

      <div className="field">
        <label>Фото блюда</label>
        <PhotoField
          value={photoUrl}
          onChange={setPhotoUrl}
          label="Добавить фото из галереи"
          onUpload={(f) => uploadRecipePhoto(f, user.familyId)}
        />
      </div>

      <div className="section-title">Ингредиенты и КБЖУ</div>
      {visibleIngredients.length > 0 ? (
        <div>
          {visibleIngredients.map((ing) => (
            <div
              key={ing.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8,
                padding: '6px 0',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <span
                style={{
                  fontWeight: 500,
                  flex: 1,
                  minWidth: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {ing.productName}
              </span>
              <span className="muted" style={{ flexShrink: 0 }}>
                {formatAmount(ing.amount)} {ing.unit}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">Ингредиенты не добавлены.</p>
      )}
      <button className="btn btn-block" style={{ marginTop: 10 }} onClick={() => setShowIngredients(true)}>
        {visibleIngredients.length ? 'Редактировать ингредиенты' : 'Добавить ингредиенты'}
      </button>

      {visibleIngredients.length > 0 && <KbjuBar total={total} />}

      <div className="field" style={{ marginTop: 16 }}>
        <label>Описание</label>
        <textarea
          className="textarea"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Кратко о блюде…"
        />
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
        <div className="field" style={{ flex: 1 }}>
          <label>
            Время приготовления
            <br />
            (минуты)
          </label>
          <input
            className="input"
            inputMode="numeric"
            value={cookTime}
            onChange={(e) => setCookTime(cleanInt(e.target.value))}
            placeholder="Например, 40"
          />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label>
            Количество
            <br />
            порций
          </label>
          <input
            className="input"
            inputMode="numeric"
            value={servings}
            onChange={(e) => setServings(cleanInt(e.target.value))}
            placeholder="Например, 4"
          />
        </div>
      </div>

      <div className="section-title">Приготовление</div>
      <StepsEditor
        steps={steps}
        onChange={setSteps}
        onUpload={(f) => uploadRecipePhoto(f, user.familyId)}
      />
    </div>
  );
}