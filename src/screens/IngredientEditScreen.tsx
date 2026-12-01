import { useMemo, useRef } from 'react';
import type { Ingredient, Product } from '../types';
import { IngredientEditor } from '../components/IngredientEditor';
import { BackButton } from '../components/BackButton';
import { ingredientsEqual } from '../lib/compare';
import { uid } from '../lib/constants';

interface Props {
  ingredients: Ingredient[];
  products: Product[];
  onChange: (ingredients: Ingredient[]) => void;
  /** Создаёт новый продукт в базе и возвращает его (нужен для подстановки id). */
  onAddProduct: (product: Omit<Product, 'id'>) => Product;
  onBack: () => void;
}

/**
 * Отдельный экран редактирования ингредиентов рецепта. Вызывается из формы
 * рецепта по кнопке «Добавить/Редактировать ингредиенты», чтобы список
 * ингредиентов не раздувал экран создания/редактирования.
 * Пустой «базовый» блок для нового рецепта поставляет RecipeForm — здесь он
 * уже есть в `ingredients`.
 */
export function IngredientEditScreen({
  ingredients,
  products,
  onChange,
  onAddProduct,
  onBack,
}: Props) {
  // Снимок ингредиентов на момент входа на экран — база для определения
  // «внесены ли изменения». Не обновляется при последующих правках.
  const initialRef = useRef(ingredients);

  // Есть ли изменения (управляет видимостью «Готово»). Сравнение по
  // идентичности строк (включая пустые): добавленная по кнопке пустая строка —
  // уже изменение, а «базовый» пустой блок (источник `ingredients` на входе)
  // изменением не считается.
  const dirty = useMemo(
    () => !ingredientsEqual(ingredients, initialRef.current),
    [ingredients],
  );

  // Выход с экрана: убираем пустые, не заполненные строки. Оставляем один
  // пустой «базовый» блок только если заполненных ингредиентов нет вовсе —
  // чтобы не копились пустые добавленные строки (см. «добавил и не заполнил»).
  function leave() {
    const filled = ingredients.filter((i) => i.productName.trim());
    const next = filled.length
      ? filled
      : [ingredients[0] ?? { id: uid(), productId: '', productName: '', amount: 0, unit: 'г' }];
    onChange(next);
    onBack();
  }

  return (
    <div style={{ paddingBottom: 20 }}>
      <div className="topbar">
        <BackButton onClick={leave} />
        <h1 style={{ flex: 1, textAlign: 'left', margin: 0, fontSize: 17 }}>Ингредиенты</h1>
        {/* Кнопка всегда в DOM, чтобы заголовок не смещался, когда изменений нет
            (visibility: hidden сохраняет занимаемое место). */}
        <button
          className="btn btn-sm btn-primary"
          onClick={leave}
          style={{ visibility: dirty ? 'visible' : 'hidden' }}
        >
          Готово
        </button>
      </div>
      <IngredientEditor
        ingredients={ingredients}
        products={products}
        onChange={onChange}
        onAddProduct={onAddProduct}
      />
    </div>
  );
}