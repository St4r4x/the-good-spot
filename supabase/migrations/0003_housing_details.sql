-- Personal notes about a tested housing. All optional.
-- "if exists" and the guard below: docker-compose runs this folder in the local
-- Postgres, which only holds the POI cache.
alter table if exists public.housing_searches
    add column if not exists status text
        check (status in ('to_contact', 'visit_planned', 'visited', 'applied', 'rejected')),
    add column if not exists price integer check (price >= 0),
    add column if not exists surface numeric(7, 1) check (surface > 0),
    add column if not exists listing_url text
        check (listing_url ~* '^https?://' and length(listing_url) <= 2000),
    add column if not exists notes text check (length(notes) <= 5000);

do $$
begin
    if to_regclass('public.housing_searches') is not null then
        drop policy if exists housing_searches_update_own on public.housing_searches;
        create policy housing_searches_update_own on public.housing_searches
            for update
            using (auth.uid() = user_id)
            with check (auth.uid() = user_id);
    end if;
end
$$;
