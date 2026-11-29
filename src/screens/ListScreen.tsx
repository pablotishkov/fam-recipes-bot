import { useMemo } from 'react';
import type { Recipe } from '../types';
import { RecipeCard } from '../components/RecipeCard';
import { fuzzyFilter } from '../lib/search';

interface Props {
  recipes: Recipe[];
  query: string;
  categoryFilter: CategoryFilter;
  onOpen: (recipe: Recipe) => void;
  /** Длительное нажатие на карточку рецепта. */
  onLongPress: (recipe: Recipe) => void;
  onAdd: () => void;
  onManageProducts: () => void;
}

/** 'all' — все рецепты, 'none' — «Общие» (без категории), иначе id категории. */
type CategoryFilter = 'all' | 'none' | string;

export function ListScreen({
  recipes,
  query,
  categoryFilter,
  onOpen,
  onLongPress,
  onAdd,
  onManageProducts,
}: Props) {
  const filtered = useMemo(() => {
    let list = fuzzyFilter(recipes, query, (r) => r.title);
    if (categoryFilter === 'none') list = list.filter((r) => !r.categoryId);
    else if (categoryFilter !== 'all') list = list.filter((r) => r.categoryId === categoryFilter);
    return list;
  }, [recipes, query, categoryFilter]);

  return (
    <div>
      {filtered.length === 0 ? (
        <div className="empty">
          {recipes.length === 0
            ? 'Пока нет рецептов. Нажмите +, чтобы добавить первый.'
            : 'Ничего не найдено по запросу.'}
        </div>
      ) : (
        filtered.map((r) => (
          <RecipeCard
            key={r.id}
            recipe={r}
            onClick={() => onOpen(r)}
            onLongPress={() => onLongPress(r)}
          />
        ))
      )}

      <button className="fab" onClick={onAdd} aria-label="Добавить рецепт">
        +
      </button>

      <button className="fab-left" onClick={onManageProducts} title="База продуктов">
        🧺
      </button>
    </div>
  );
}