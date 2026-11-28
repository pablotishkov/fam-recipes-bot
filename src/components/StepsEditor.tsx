import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { RecipeStep } from '../types';
import { uid } from '../lib/constants';
import { PhotoField } from './PhotoField';

/** Компактная иконка-кнопка (↑, ↓) — достаточно большая для пальца. */
const iconBtnStyle: CSSProperties = {
  width: 30,
  height: 30,
  padding: 0,
  fontSize: 15,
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
  steps: RecipeStep[];
  onChange: (steps: RecipeStep[]) => void;
  /** Асинхронная загрузка фото шага (сжатие + Storage). */
  onUpload?: (file: File) => Promise<string>;
}

export function StepsEditor({ steps, onChange, onUpload }: Props) {
  // FLIP-анимация перестановки (как в IngredientEditor): после изменения
  // порядка плавно сдвигаем карточки, чья вертикальная позиция изменилась.
  // Анимируем только при изменении ПОРЯДКА, а не при вводе текста — иначе
  // окно «прыгает» при наборе.
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevTops = useRef<Map<string, number>>(new Map());
  const prevOrder = useRef<string[]>([]);
  useLayoutEffect(() => {
    const ids = steps.map((s) => s.id);
    const orderChanged =
      ids.length !== prevOrder.current.length ||
      ids.some((id, i) => id !== prevOrder.current[i]);
    prevOrder.current = ids;
    if (!orderChanged) return;

    for (const s of steps) {
      const el = itemRefs.current.get(s.id);
      const prev = prevTops.current.get(s.id);
      if (!el || prev == null) continue;
      const delta = prev - el.getBoundingClientRect().top;
      if (Math.abs(delta) < 0.5) continue;
      el.style.transition = 'none';
      el.style.transform = `translateY(${delta}px)`;
      el.getBoundingClientRect();
      el.style.transition = 'transform 0.25s ease';
      el.style.transform = 'translateY(0)';
    }
  }, [steps]);

  function update(id: string, patch: Partial<RecipeStep>) {
    onChange(steps.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function add() {
    onChange([...steps, { id: uid(), text: '' }]);
  }

  function remove(id: string) {
    onChange(steps.filter((s) => s.id !== id));
  }

  /** Сдвиг шага вверх (dir = -1) или вниз (dir = 1) на одну позицию. */
  function move(id: string, dir: -1 | 1) {
    const idx = steps.findIndex((s) => s.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= steps.length) return;
    // Захватываем позиции ДО перестановки — база для FLIP-анимации.
    const tops = new Map<string, number>();
    for (const s of steps) {
      const el = itemRefs.current.get(s.id);
      tops.set(s.id, el ? el.getBoundingClientRect().top : 0);
    }
    prevTops.current = tops;
    const next = [...steps];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  }

  return (
    <div>
      {steps.map((step, i) => {
        const isFirst = i === 0;
        const isLast = i === steps.length - 1;
        return (
          <div
            key={step.id}
            className="card"
            style={{ marginBottom: 10, padding: 12 }}
            ref={(el) => {
              if (el) itemRefs.current.set(step.id, el);
              else itemRefs.current.delete(step.id);
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Номер следует за порядком в массиве — после перестановки всегда корректный. */}
                <strong>Шаг {i + 1}</strong>
                <button
                  onClick={() => move(step.id, -1)}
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
                  onClick={() => move(step.id, 1)}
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
              <button className="btn btn-sm btn-danger" onClick={() => remove(step.id)}>
                Удалить
              </button>
            </div>
            <textarea
              className="textarea"
              style={{ minHeight: 70 }}
              value={step.text}
              onChange={(e) => update(step.id, { text: e.target.value })}
              placeholder="Что сделать на этом шаге…"
            />
            <div style={{ marginTop: 8 }}>
              <PhotoField
                value={step.photoUrl}
                onChange={(dataUrl) => update(step.id, { photoUrl: dataUrl })}
                label="Фото шага (необязательно)"
                onUpload={onUpload}
              />
            </div>
          </div>
        );
      })}

      <button className="btn btn-block" onClick={add}>
        Добавить шаг
      </button>
    </div>
  );
}