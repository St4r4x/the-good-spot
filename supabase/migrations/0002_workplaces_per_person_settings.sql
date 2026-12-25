-- Travel settings of the second workplace. NULL = same as the first one.
-- "if exists": docker-compose runs this folder in the local Postgres, which
-- only holds the POI cache.
alter table if exists public.workplaces
    add column if not exists minutes2 integer,
    add column if not exists modes2 text[];
