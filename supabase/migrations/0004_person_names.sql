-- First names shown instead of "Lieu 1" and "Lieu 2". Both optional.
-- "if exists": docker-compose runs this folder in the local Postgres, which
-- only holds the POI cache.
alter table if exists public.workplaces
    add column if not exists name1 text check (length(name1) <= 40),
    add column if not exists name2 text check (length(name2) <= 40);
