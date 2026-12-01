import type { Ingredient, RecipeStep } from '../types';

/**
 * Глубокое сравнение ингредиентов по содержимому и порядку (включая пустые
 * строки). Используется для определения «внесены ли изменения» на экране
 * формы рецепта и редактирования ингредиентов: добавленная, но не заполненная
 * строка считается изменением (в отличие от пустого авто-блока по умолчанию).
 */
export function ingredientsEqual(a: Ingredient[], b: Ingredient[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.productId !== y.productId ||
      x.productName !== y.productName ||
      x.amount !== y.amount ||
      x.unit !== y.unit
    ) {
      return false;
    }
  }
  return true;
}

/** Глубокое сравнение шагов по содержимому и порядку (включая пустые). */
export function stepsEqual(a: RecipeStep[], b: RecipeStep[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x.id !== y.id || x.text !== y.text || x.photoUrl !== y.photoUrl) {
      return false;
    }
  }
  return true;
}