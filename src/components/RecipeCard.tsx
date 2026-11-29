import { useRef } from 'react';
import type { Recipe } from '../types';

interface Props {
  recipe: Recipe;
  onClick: () => void;
  /** Вызывается при длительном нажатии (например, открыть меню действий). */
  onLongPress?: () => void;
}

const THUMB_SIZE = 56;
const LONG_PRESS_MS = 500;
/** Смещение пальца, после которого жест перестаёт считаться удержанием. */
const MOVE_THRESHOLD = 10;

export function RecipeCard({ recipe, onClick, onLongPress }: Props) {
  const count = recipe.ingredients.length;
  // Таймер удержания; longFired — было ли уже обработано как длинное нажатие
  // (чтобы клик по отпусканию не сработал второй раз).
  const timer = useRef<number | undefined>(undefined);
  const longFired = useRef(false);
  const start = useRef({ x: 0, y: 0 });

  function clearTimer() {
    if (timer.current != null) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
  }

  function onPointerDown(e: React.PointerEvent) {
    longFired.current = false;
    start.current = { x: e.clientX, y: e.clientY };
    clearTimer();
    if (!onLongPress) return;
    timer.current = window.setTimeout(() => {
      longFired.current = true;
      onLongPress();
    }, LONG_PRESS_MS);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (timer.current == null) return;
    if (Math.abs(e.clientX - start.current.x) + Math.abs(e.clientY - start.current.y) > MOVE_THRESHOLD) {
      clearTimer();
    }
  }

  function handleClick() {
    clearTimer();
    // Если только что сработало длинное нажатие — не открываем рецепт.
    if (longFired.current) {
      longFired.current = false;
      return;
    }
    onClick();
  }

  return (
    <button
      className="card recipe-card"
      onClick={handleClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={clearTimer}
      onPointerCancel={clearTimer}
      onPointerLeave={clearTimer}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div
          style={{
            width: THUMB_SIZE,
            height: THUMB_SIZE,
            borderRadius: 10,
            flexShrink: 0,
            overflow: 'hidden',
            background: 'var(--surface-2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 26,
          }}
        >
          {recipe.photoUrl ? (
            <img
              src={recipe.photoUrl}
              alt={recipe.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <span aria-hidden>🍽</span>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="title">{recipe.title || 'Без названия'}</div>
          <div className="meta">
            {count > 0 ? `${count} ${pluralIng(count)}` : 'Нет ингредиентов'}
          </div>
        </div>
      </div>
    </button>
  );
}

function pluralIng(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'ингредиент';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'ингредиента';
  return 'ингредиентов';
}