import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Ingredient, Product, Unit } from '../types';
import { UNITS, uid } from '../lib/constants';
import { AmountInput } from './AmountInput';
import { fuzzyFilter } from '../lib/search';
import {
  emptyProductDraft,
  ProductSheet,
  type ProductSheetResult,
} from './ProductSheet';

/** Компактная иконка-кнопка (↑, ↓, ✕) — достаточно большая для пальца. */
const iconBtnStyle: CSSProperties = {
  width: 34,
  height: 34,
  padding: 0,
  fontSize: 16,
  lineHeight: 1,
  flexShrink: 0,
  border: '1px solid var(--border)',
  borderRadius: 8,
  background: 'var(--surface)',
  color: 'var(--text-2)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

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

  // FLIP-анимация перестановки: после изменения порядка сравниваем прошлые и
  // текущие вертикальные позиции карточек и плавно сдвигаем те, что поехали.
  // Анимируем только при изменении ПОРЯДКА, а не при вводе текста — иначе
  // окно «прыгает» при наборе.
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevTops = useRef<Map<string, number>>(new Map());
  const prevOrder = useRef<string[]>([]);
  useLayoutEffect(() => {
    const ids = ingredients.map((i) => i.id);
    const orderChanged =
      ids.length !== prevOrder.current.length ||
      ids.some((id, i) => id !== prevOrder.current[i]);
    prevOrder.current = ids;
    if (!orderChanged) return;

    for (const ing of ingredients) {
      const el = itemRefs.current.get(ing.id);
      const prev = prevTops.current.get(ing.id);
      if (!el || prev == null) continue;
      const delta = prev - el.getBoundingClientRect().top;
      if (Math.abs(delta) < 0.5) continue;
      el.style.transition = 'none';
      el.style.transform = `translateY(${delta}px)`;
      // Принудительный reflow, чтобы обратная трансформация применилась.
      el.getBoundingClientRect();
      el.style.transition = 'transform 0.25s ease';
      el.style.transform = 'translateY(0)';
    }
  }, [ingredients]);

  function update(id: string, patch: Partial<Ingredient>) {
    onChange(ingredients.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  function add() {
    onChange([...ingredients, { id: uid(), productId: '', productName: '', amount: 0, unit: 'г' }]);
  }

  function remove(id: string) {
    if (!window.confirm('Удалить этот ингредиент?')) return;
    onChange(ingredients.filter((i) => i.id !== id));
    if (sheetId === id) setSheetId(null);
  }

  /** Сдвиг ингредиента вверх (dir = -1) или вниз (dir = 1) на одну позицию. */
  function move(id: string, dir: -1 | 1) {
    const idx = ingredients.findIndex((i) => i.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ingredients.length) return;
    // Захватываем позиции ДО перестановки — база для FLIP-анимации.
    // Делаем это именно здесь, чтобы база всегда была точной (и для «вверх»,
    // и для «вниз»), а не зависела от предыдущего рендера.
    const tops = new Map<string, number>();
    for (const ing of ingredients) {
      const el = itemRefs.current.get(ing.id);
      tops.set(ing.id, el ? el.getBoundingClientRect().top : 0);
    }
    prevTops.current = tops;
    const next = [...ingredients];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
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

      {ingredients.map((ing, idx) => {
        // Ищем продукт по id, а если id не совпал (например, после синхронизации
        // id мог разойтись) — по имени. Это не даёт снова показать форму
        // добавления для продукта, который уже есть в базе.
        const product =
          products.find((p) => p.id === ing.productId) ||
          products.find(
            (p) => p.name.toLowerCase() === (ing.productName ?? '').trim().toLowerCase(),
          );
        const isFirst = idx === 0;
        const isLast = idx === ingredients.length - 1;
        return (
          <div
            key={ing.id}
            className="card"
            style={{ marginBottom: 8, padding: 10 }}
            ref={(el) => {
              if (el) itemRefs.current.set(ing.id, el);
              else itemRefs.current.delete(ing.id);
            }}
          >
            {/* Верхняя строка: поле продукта + ↑ ↓ ✕ */}
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8 }}>
              <div className="autocomplete" style={{ flex: 1, minWidth: 0 }}>
                <input
                  className="input"
                  style={{ width: '100%' }}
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
              <button
                onClick={() => move(ing.id, -1)}
                disabled={isFirst}
                title="Переместить выше"
                style={{
                  ...iconBtnStyle,
                  ...(isFirst ? { opacity: 0.4, cursor: 'not-allowed' } : {}),
                }}
              >
                ↑
              </button>
              <button
                onClick={() => move(ing.id, 1)}
                disabled={isLast}
                title="Переместить ниже"
                style={{
                  ...iconBtnStyle,
                  ...(isLast ? { opacity: 0.4, cursor: 'not-allowed' } : {}),
                }}
              >
                ↓
              </button>
            </div>

            <div className="ingredient-row" style={{ gridTemplateColumns: '1fr 84px 96px 36px' }}>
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
                onClick={() => remove(ing.id)}
                title="Удалить"
                style={{ ...iconBtnStyle, color: 'var(--danger)', borderColor: 'var(--danger)' }}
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