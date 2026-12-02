-- Limit weekly goals and long-term goals (ADR-0029): the third type of habit reaches them too,
-- and the local database admits it as well (src/data/migrations.ts). The constraints keep
-- their names, the ones Postgres gave them when the tables were created.

alter table public.weekly_goals drop constraint weekly_goals_type_check;

alter table public.weekly_goals
  add constraint weekly_goals_type_check
  check (type in ('boolean', 'quantitative', 'limit'));

alter table public.long_term_goals drop constraint long_term_goals_type_check;

alter table public.long_term_goals
  add constraint long_term_goals_type_check
  check (type in ('boolean', 'quantitative', 'limit'));
