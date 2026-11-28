import type { Ingredient, Product } from '../types';
import { IngredientEditor } from '../components/IngredientEditor';
import { BackButton } from '../components/BackButton';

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