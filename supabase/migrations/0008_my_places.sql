-- Places a person adds by hand (a club, a childcare, relatives), and how long it takes
-- to get there from each tested housing.
create table if not exists public.my_places (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    name text not null check (length(name) between 1 and 40),
    resolved_address text not null check (length(resolved_address) <= 500),
    lat double precision not null check (lat between -90 and 90),
    lon double precision not null check (lon between -180 and 180),
    created_at timestamptz not null default now()
);
create index if not exists my_places_user_id_idx on public.my_places (user_id);

alter table public.my_places enable row level security;
drop policy if exists my_places_own on public.my_places;
create policy my_places_own on public.my_places
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
revoke all on public.my_places from public, anon, authenticated;
grant select, insert, update, delete on public.my_places to authenticated, service_role;

-- By "lat,lon" of the place: {"48.9,2.3": {"minutes": 12, "mode": "walk"}}, or null
-- without any route. NULL when nothing was computed yet.
alter table public.housing_searches
    add column if not exists place_trips jsonb
        check (jsonb_typeof(place_trips) = 'object' and length(place_trips::text) <= 4000);
