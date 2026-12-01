import { useEffect, useRef, useState } from 'react';
import type { Product } from '../types';
import { iconBtnStyle } from '../lib/constants';
import { cleanDecimal } from '../lib/numbers';

/** Поля формы продукта как строки (как вводятся в инпуты). */
export interface ProductDraft {
  name: string;
  calories: string;
  protein: string;
  fat: string;
  carbs: string;
  gramsShp: string;
  gramsBank: string;
}

/** Результат сохранения продукта. */
export interface ProductSheetResult {
  name: string;
  kbju: Product['kbju'];
  gramsPerUnit?: Product['gramsPerUnit'];
}

export const emptyProductDraft: ProductDraft = {
  name: '',
  calories: '',
  protein: '',
  fat: '',
  carbs: '',
  gramsShp: '',
  gramsBank: '',
};

interface Props {
  open: boolean;
  title: string;
  submitLabel: string;
  initialDraft: ProductDraft;
  /** Синхронизация названия с внешним полем (используется в редакторе рецепта). */
  onNameChange?: (name: string) => void;
  onSave: (result: ProductSheetResult) => void;
  onClose: () => void;
  /** Если задан — показывается кнопка «Удалить продукт» (только из базы продуктов). */
  onDelete?: () => void;
}

/**
 * Шторка снизу для добавления/редактирования продукта. Общая для экрана
 * «База продуктов» и редактора рецепта (добавление ингредиента в базу).
 * Закрывается по тапу на затемнённый фон или по кнопке «Отмена».
 */
export function ProductSheet({
  open,
  title,
  submitLabel,
  initialDraft,
  onNameChange,
  onSave,
  onClose,
  onDelete,
}: Props) {
  const [draft, setDraft] = useState<ProductDraft>(initialDraft);

  // Сброс черновика только в момент открытия. Храним initialDraft в рефе,
  // чтобы правки внутри шторки (которые через onNameChange меняют внешний
  // initialDraft) не затирались при ре-рендере родителя.
  const initialRef = useRef(initialDraft);
  initialRef.current = initialDraft;
  const prevOpen = useRef(open);
  useEffect(() => {
    if (open && !prevOpen.current) setDraft(initialRef.current);
    prevOpen.current = open;
  }, [open]);

  // Анимация закрытия: держим шторку в DOM, пока идёт sheet-down, затем
  // размонтируем по событию окончания анимации.
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) {
      setClosing(false);
      setMounted(true);
    } else {
      setClosing(true);
    }
  }, [open]);

  if (!mounted) return null;

  function setName(name: string) {
    setDraft((d) => ({ ...d, name }));
    onNameChange?.(name);
  }

  function buildGrams(): Product['gramsPerUnit'] | undefined {
    const num = (s: string) => (s.trim() === '' ? 0 : Number(s));
    const gramsPerUnit: Product['gramsPerUnit'] = {};
    const shp = num(draft.gramsShp);
    const bank = num(draft.gramsBank);
    if (shp > 0) gramsPerUnit.шт = shp;
    if (bank > 0) gramsPerUnit.банка = bank;
    return Object.keys(gramsPerUnit).length ? gramsPerUnit : undefined;
  }

  function handleSave() {
    if (!draft.name.trim()) return;
    const num = (s: string) => (s.trim() === '' ? 0 : Number(s));
    onSave({
      name: draft.name.trim(),
      kbju: {
        calories: num(draft.calories),
        protein: num(draft.protein),
        fat: num(draft.fat),
        carbs: num(draft.carbs),
      },
      gramsPerUnit: buildGrams(),
    });
  }

  return (
    <div
      className={`sheet-overlay${closing ? ' sheet-overlay-closing' : ''}`}
      onClick={onClose}
    >
      <div
        className={`sheet${closing ? ' sheet-closing' : ''}`}
        style={{ position: 'relative' }}
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={() => {
          if (closing) {
            setClosing(false);
            setMounted(false);
          }
        }}
      >
        {onDelete && (
          <button
            onClick={onDelete}
            title="Удалить продукт"
            aria-label="Удалить продукт"
            style={{
              ...iconBtnStyle,
              position: 'absolute',
              top: 20,
              right: 20,
              color: 'var(--danger)',
              borderColor: 'var(--danger)',
            }}
          >
            ✕
          </button>
        )}
        <div className="sheet-title">{title}</div>
        <div style={{ padding: '0 16px 8px', maxHeight: '78vh', overflowY: 'auto' }}>
          <div className="field">
            <label>Название продукта</label>
            <input
              className="input"
              value={draft.name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например, Киноа"
            />
          </div>

          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
            КБЖУ на 100 г:
          </div>
          <div className="ingredient-row" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
            <input className="input" placeholder="ккал" inputMode="decimal" value={draft.calories}
              onChange={(e) => setDraft({ ...draft, calories: cleanDecimal(e.target.value) })} />
            <input className="input" placeholder="белки" inputMode="decimal" value={draft.protein}
              onChange={(e) => setDraft({ ...draft, protein: cleanDecimal(e.target.value) })} />
            <input className="input" placeholder="жиры" inputMode="decimal" value={draft.fat}
              onChange={(e) => setDraft({ ...draft, fat: cleanDecimal(e.target.value) })} />
            <input className="input" placeholder="углев." inputMode="decimal" value={draft.carbs}
              onChange={(e) => setDraft({ ...draft, carbs: cleanDecimal(e.target.value) })} />
          </div>

          <div className="muted" style={{ fontSize: 13, margin: '12px 0 6px' }}>
            Вес одной единицы (необязательно, для невесовых единиц):
          </div>
          <div className="ingredient-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <input className="input" placeholder="г в 1 шт" inputMode="decimal" value={draft.gramsShp}
              onChange={(e) => setDraft({ ...draft, gramsShp: cleanDecimal(e.target.value) })} />
            <input className="input" placeholder="г в 1 банке" inputMode="decimal" value={draft.gramsBank}
              onChange={(e) => setDraft({ ...draft, gramsBank: cleanDecimal(e.target.value) })} />
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>
              {submitLabel}
            </button>
            <button className="btn" onClick={onClose}>
              Отмена
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}