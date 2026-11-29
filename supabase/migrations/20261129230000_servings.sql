-- ============================================================
-- Миграция 20261129230000: количество порций рецепта
-- Дата создания/применения: 2026-11-29 23:00
--
-- Добавляет колонку servings (целое число порций) к рецептам и
-- расширяет save_recipe параметром p_servings, сохраняя при этом
-- p_category_id и p_cook_time_minutes (добавлены предыдущими миграциями).
--
-- Идемпотентна: при повторном применении не ломается.
-- ============================================================

alter table public.recipes
  add column if not exists servings int;

-- Удаляем возможные перегрузки save_recipe (со старым набором аргументов),
-- чтобы осталась ровно одна функция с полным набором параметров.
-- Вариант БЕЗ p_servings (категория + время приготовления, 12 аргументов).
drop function if exists public.save_recipe(uuid, uuid, uuid, text, text, text, uuid, int, timestamptz, timestamptz, jsonb, jsonb);

-- Итоговая функция: категория + время приготовления + порции.
create or replace function public.save_recipe(
  p_id uuid,
  p_family_id uuid,
  p_created_by uuid,
  p_title text,
  p_description text,
  p_photo_url text,
  p_category_id uuid,
  p_cook_time_minutes int,
  p_servings int,
  p_created_at timestamptz,
  p_updated_at timestamptz,
  p_ingredients jsonb,
  p_steps jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  -- Разрешаем только члену семьи писать рецепты в свою семью.
  if v_me is null
     or not exists (
        select 1 from public.profiles
        where id = v_me and family_id = p_family_id
     ) then
    raise exception 'Нет доступа к этой семье';
  end if;

  insert into public.recipes (id, title, description, photo_url, category_id, cook_time_minutes, servings, family_id, created_by, created_at, updated_at)
  values (p_id, p_title, p_description, p_photo_url, p_category_id, p_cook_time_minutes, p_servings, p_family_id, p_created_by, p_created_at, p_updated_at)
  on conflict (id) do update
    set title             = excluded.title,
        description       = excluded.description,
        photo_url         = excluded.photo_url,
        category_id       = excluded.category_id,
        cook_time_minutes = excluded.cook_time_minutes,
        servings          = excluded.servings,
        family_id         = excluded.family_id,
        created_by        = excluded.created_by,
        updated_at        = excluded.updated_at;

  delete from public.ingredients where recipe_id = p_id;
  delete from public.steps where recipe_id = p_id;

  insert into public.ingredients (recipe_id, product_id, product_name, amount, unit, position)
  select p_id,
         (e->>'product_id')::uuid,
         e->>'product_name',
         (e->>'amount')::numeric,
         e->>'unit',
         (e->>'position')::int
  from jsonb_array_elements(coalesce(p_ingredients, '[]'::jsonb)) e;

  insert into public.steps (recipe_id, position, text, photo_url)
  select p_id, (e->>'position')::int, e->>'text', e->>'photo_url'
  from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) e;
end;
$$;

revoke all on function public.save_recipe(uuid, uuid, uuid, text, text, text, uuid, int, int, timestamptz, timestamptz, jsonb, jsonb) from public;
grant execute on function public.save_recipe(uuid, uuid, uuid, text, text, text, uuid, int, int, timestamptz, timestamptz, jsonb, jsonb) to authenticated;

-- Обновляем кэш схемы PostgREST, чтобы новый набор аргументов подхватился.
NOTIFY pgrst, 'reload schema';