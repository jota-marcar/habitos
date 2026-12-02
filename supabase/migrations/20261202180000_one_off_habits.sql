-- One-off habits (RF-06, ADR-0030): a habit that is due on the day it starts only, which the
-- local database admits too (src/data/migrations.ts). Every habit that already exists repeats
-- every week, and so does one uploaded by a version of the app that does not send the column.
--
-- Unlike weekly goals, nothing checks that a one-off habit is not archived: a version of the
-- app that does not know one-off habits could archive one, and its upload would be rejected.

alter table public.habits
  add column recurring boolean not null default true;
