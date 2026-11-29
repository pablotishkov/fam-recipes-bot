import { useState } from 'react';
import type { Product } from '../types';
import { addProduct, deleteProduct, getProducts, updateProduct } from '../lib/store';
import { formatKbju } from '../lib/nutrition';
import { fuzzyFilter } from '../lib/search';
import { BackButton } from '../components/BackButton';
import {
  emptyProductDraft,
  ProductSheet,
  type ProductDraft,
  type ProductSheetResult,
} from '../components/ProductSheet';

interface Props {
  onBack: () => void;
  familyId?: string;
}

export function ProductsScreen({ onBack, familyId }: Props) {
  const [showSheet, setShowSheet] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const products = getProducts();
  const filtered = fuzzyFilter(products, query, (p) => p.name);

  const editingProduct = editingId
    ? products.find((p) => p.id === editingId)
    : undefined;

  const initialDraft: ProductDraft = editingProduct
    ? {
        name: editingProduct.name,
        calories: String(editingProduct.kbju.calories),
        protein: String(editingProduct.kbju.protein),
        fat: String(editingProduct.kbju.fat),
        carbs: String(editingProduct.kbju.carbs),
        gramsShp:
          editingProduct.gramsPerUnit?.шт != null
            ? String(editingProduct.gramsPerUnit.шт)
            : '',
        gramsBank:
          editingProduct.gramsPerUnit?.банка != null
            ? String(editingProduct.gramsPerUnit.банка)
            : '',
      }
    : emptyProductDraft;

  function openAdd() {
    setEditingId(null);
    setShowSheet(true);
  }

  function openEdit(p: Product) {
    setEditingId(p.id);
    setShowSheet(true);
  }

  /** Переключение: повторный клик по открытому продукту закрывает шторку. */
  function toggleEdit(p: Product) {
    if (showSheet && editingId === p.id) closeSheet();
    else openEdit(p);
  }

  function closeSheet() {
    setShowSheet(false);
    setEditingId(null);
  }

  function handleSave(result: ProductSheetResult) {
    if (editingId) {
      updateProduct({ id: editingId, ...result }, familyId);
    } else {
      addProduct(result, familyId);
    }
    closeSheet();
  }

  function handleDelete() {
    if (!editingId) return;
    if (!window.confirm('Удалить продукт?')) return;
    deleteProduct(editingId);
    closeSheet();
  }

  return (
    <div>
      <div style={{ position: 'sticky', top: 0, zIndex: 20, background: 'var(--bg)' }}>
        <div className="topbar" style={{ position: 'static' }}>
          <BackButton onClick={onBack} />
          <h1 style={{ fontSize: 17 }}>База продуктов</h1>
          <button className="btn btn-icon btn-primary" onClick={openAdd}>
            +
          </button>
        </div>

        <input
          className="search"
          placeholder="Поиск продукта…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filtered.map((p) => (
        <div key={p.id}>
          <button
            className="card"
            style={{ marginBottom: 8, padding: 12, width: '100%', textAlign: 'left' }}
            onClick={() => toggleEdit(p)}
            title="Нажмите, чтобы изменить"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600 }}>{p.name}</span>
              <span className="badge">{p.kbju.calories} ккал</span>
            </div>
            <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              Б {formatKbju(p.kbju.protein)} · Ж {formatKbju(p.kbju.fat)} · У{' '}
              {formatKbju(p.kbju.carbs)} (на 100 г)
            </div>
            {(p.gramsPerUnit?.шт != null || p.gramsPerUnit?.банка != null) && (
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {p.gramsPerUnit?.шт != null && `1 шт = ${p.gramsPerUnit.шт} г`}
                {p.gramsPerUnit?.шт != null && p.gramsPerUnit?.банка != null && ' · '}
                {p.gramsPerUnit?.банка != null && `1 банка = ${p.gramsPerUnit.банка} г`}
              </div>
            )}
          </button>
        </div>
      ))}

      {filtered.length === 0 && (
        <p className="empty" style={{ padding: 24 }}>
          {query.trim()
            ? 'Ничего не найдено по запросу.'
            : 'Продуктов пока нет. Добавьте первый через кнопку +.'}
        </p>
      )}

      <ProductSheet
        open={showSheet}
        title={editingId ? 'Изменить продукт' : 'Новый продукт'}
        submitLabel={editingId ? 'Сохранить' : 'Добавить в базу'}
        initialDraft={initialDraft}
        onSave={handleSave}
        onClose={closeSheet}
        onDelete={editingId ? handleDelete : undefined}
      />
    </div>
  );
}