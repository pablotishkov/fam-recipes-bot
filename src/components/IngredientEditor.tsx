import { useState } from 'react';
import type { Ingredient, Product, Unit } from '../types';
import { UNITS, uid } from '../lib/constants';
import { AmountInput } from './AmountInput';
import { fuzzyFilter } from '../lib/search';
import {
  emptyProductDraft,
  ProductSheet,
  type ProductSheetResult,
} from './ProductSheet';

interface Props {
  ingredients: Ingredient[];
  products: Product[];
  onChange: (ingredients: Ingredient[]) => void;
  /** Создаёт новый продукт в базе и возвращает его (нужен для подстановки id). */
  onAddProduct: (product: Omit<Product, 'id'>) => Product;
}

export function IngredientEditor({ ingredients, products, onChange, onAddProduct }: Props) {
  // Интредиент, у которого открыт выпадающий список продуктов.
  const [openId, setOpenId] = useState<string | null>(null);
  // Ингредиент, для которого открыта шторка «Добавить в базу продуктов».
  const [sheetId, setSheetId] = useState<string | null>(null);

  const openIng = ingredients.find((i) => i.id === openId);
  const suggestions =
    openIng && openIng.productName.trim()
      ? fuzzyFilter(products, openIng.productName, (p) => p.name).slice(0, 6)
      : [];

  const sheetIng = ingredients.find((i) => i.id === sheetId);
  const sheetDraft = sheetIng
    ? { ...emptyProductDraft, name: sheetIng.productName }
    : emptyProductDraft;

  function update(id: string, patch: Partial<Ingredient>) {
    onChange(ingredients.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  function add() {
    onChange([...ingredients, { id: uid(), productId: '', productName: '', amount: 0, unit: 'г' }]);
  }

  function remove(id: string) {
    onChange(ingredients.filter((i) => i.id !== id));
    if (sheetId === id) setSheetId(null);
  }

  function onProductName(id: string, name: string) {
    const match = products.find(
      (p) => p.name.toLowerCase() === name.trim().toLowerCase(),
    );
    update(id, {
      productName: name,
      productId: match ? match.id : '',
    });
  }

  function saveCustomProduct(id: string, result: ProductSheetResult) {
    const product = onAddProduct({
      name: result.name,
      kbju: result.kbju,
      gramsPerUnit: result.gramsPerUnit,
    });
    update(id, { productId: product.id, productName: product.name });
    setSheetId(null);
  }

  return (
    <div>
      {ingredients.length === 0 && (
        <p className="muted">Добавьте ингредиенты, чтобы посчитать КБЖУ блюда.</p>
      )}

      {ingredients.map((ing) => {
        // Ищем продукт по id, а если id не совпал (например, после синхронизации
        // id мог разойтись) — по имени. Это не даёт снова показать форму
        // добавления для продукта, который уже есть в базе.
        const product =
          products.find((p) => p.id === ing.productId) ||
          products.find(
            (p) => p.name.toLowerCase() === (ing.productName ?? '').trim().toLowerCase(),
          );
        return (
          <div key={ing.id} className="card" style={{ marginBottom: 8, padding: 12 }}>
            <div className="autocomplete">
              <input
                className="input"
                style={{ width: '100%', marginBottom: 8 }}
                value={ing.productName}
                placeholder="Продукт"
                onChange={(e) => onProductName(ing.id, e.target.value)}
                onFocus={() => setOpenId(ing.id)}
                onBlur={() =>
                  setTimeout(() => setOpenId((cur) => (cur === ing.id ? null : cur)), 150)
                }
              />
              {openId === ing.id && suggestions.length > 0 && (
                <div className="autocomplete-list">
                  {suggestions.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="autocomplete-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onProductName(ing.id, p.name);
                        setOpenId(null);
                      }}
                    >
                      <span className="autocomplete-name">{p.name}</span>
                      <span className="autocomplete-hint">{p.kbju.calories} ккал/100г</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="ingredient-row" style={{ gridTemplateColumns: '1fr 84px 96px 40px' }}>
              <span className="muted" style={{ fontSize: 13, alignSelf: 'center' }}>Количество</span>
              <AmountInput
                className="input"
                value={ing.amount}
                placeholder="Кол-во"
                onChange={(n) => update(ing.id, { amount: n })}
              />
              <select
                className="input"
                value={ing.unit}
                onChange={(e) => update(ing.id, { unit: e.target.value as Unit })}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <button
                className="btn btn-icon btn-danger"
                onClick={() => remove(ing.id)}
                title="Удалить"
              >
                ✕
              </button>
            </div>

            {product ? (
              <div className="muted" style={{ fontSize: 12 }}>
                КБЖУ на 100 г: {product.kbju.calories} ккал · б {product.kbju.protein} ·
                ж {product.kbju.fat} · у {product.kbju.carbs}
              </div>
            ) : ing.productName ? (
              <div style={{ marginTop: 8 }}>
                <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
                  «{ing.productName}» нет в базе — укажите КБЖУ и сохраните в базу.
                </div>
                <button
                  className="btn btn-primary btn-block"
                  onClick={() => setSheetId(ing.id)}
                >
                  Добавить в базу продуктов
                </button>
              </div>
            ) : null}
          </div>
        );
      })}

      <button className="btn btn-block" onClick={add}>
        Добавить ингредиент
      </button>

      <ProductSheet
        open={sheetId != null}
        title="Новый продукт"
        submitLabel="Добавить в базу"
        initialDraft={sheetDraft}
        onNameChange={(name) => sheetId && update(sheetId, { productName: name })}
        onSave={(result) => saveCustomProduct(sheetId!, result)}
        onClose={() => setSheetId(null)}
      />
    </div>
  );
}