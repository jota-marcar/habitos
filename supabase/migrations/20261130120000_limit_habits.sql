-- Limit habits (RF-64, ADR-0028): a third type of habit, which the local database admits too
-- (src/data/migrations.ts). The constraint keeps its name, the one Postgres gave it in the
-- initial schema.

alter table public.habits drop constraint habits_type_check;

alter table public.habits
  add constraint habits_type_check
  check (type in ('boolean', 'quantitative', 'limit'));
