-- When each person must be at work (NULL = 09:00, and NULL for the second one =
-- same as the first), and how to get there from each tested housing.
-- "if exists": docker-compose runs this folder in the local Postgres, which
-- only holds the POI cache.
alter table if exists public.workplaces
    add column if not exists arrive_at text
        check (arrive_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    add column if not exists arrive_at2 text
        check (arrive_at2 ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- Steps of the trip as returned by the backend. NULL when only its duration is
-- known, as for housings tested before this migration.
alter table if exists public.housing_searches
    add column if not exists trip1 jsonb check (length(trip1::text) <= 20000),
    add column if not exists trip2 jsonb check (length(trip2::text) <= 20000);
