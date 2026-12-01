import { useEffect } from 'react';
import type { Ingredient, Product } from '../types';
import { IngredientEditor } from '../components/IngredientEditor';
import { BackButton } from '../components/BackButton';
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
 */
export function IngredientEditScreen({
  ingredients,
  products,
  onChange,
  onAddProduct,
  onBack,
}: Props) {
  // При первом заходе на экран с пустым списком сразу подкладываем первый
  // (пустой) ингредиент — чтобы не требовалось лишний раз жать «Добавить
  // ингредиент», а сразу заполнять блок.
  useEffect(() => {
    if (ingredients.length === 0) {
      onChange([{ id: uid(), productId: '', productName: '', amount: 0, unit: 'г' }]);
    }
    // Пустые зависимости: подкладываем пустой ингредиент только при монтировании
    // экрана (каждый заход со стороны формы рецепта), не при дальнейших правках.
  }, []);

  return (
    <div style={{ paddingBottom: 20 }}>
      <div className="topbar">
        <BackButton onClick={onBack} />
        <h1 style={{ fontSize: 17 }}>Ингредиенты</h1>
        <button className="btn btn-sm btn-primary" onClick={onBack}>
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