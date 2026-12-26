-- What the "api" Edge Function needs to remember between two calls.

-- Calls per key ("user:<id>", or "transitous" for everyone together) and per hour.
create table if not exists public.quota_usage (
    key text not null,
    hour timestamptz not null,
    used integer not null,
    primary key (key, hour)
);
-- No policy: only the function's own key goes past this.
alter table public.quota_usage enable row level security;

-- Counts p_cost calls, unless that goes over p_limit in 24 hours. Hours are counted
-- whole, so the limit is never exceeded, but a call can weigh up to 25 hours.
create or replace function public.use_quota(p_key text, p_limit integer, p_cost integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
    this_hour constant timestamptz := date_trunc('hour', now());
    already_used integer;
begin
    -- Two calls at the same time must not both take the last one.
    perform pg_advisory_xact_lock(hashtextextended('use_quota:' || p_key, 0));
    delete from public.quota_usage q
        where q.key = p_key and q.hour <= now() - interval '25 hours';
    select coalesce(sum(q.used), 0) into already_used
        from public.quota_usage q where q.key = p_key;
    if already_used + p_cost > p_limit then
        return false;
    end if;
    insert into public.quota_usage as q (key, hour, used) values (p_key, this_hour, p_cost)
        on conflict (key, hour) do update set used = q.used + excluded.used;
    return true;
end;
$$;

-- One value rather than rows, which the API caps at 1000.
create or replace function public.read_poi_cache(
    p_x1 integer, p_y1 integer, p_x2 integer, p_y2 integer, p_groups text[]
)
returns jsonb
language sql
stable
set search_path = ''
as $$
    select coalesce(
        jsonb_agg(jsonb_build_object(
            'x', c.tile_x, 'y', c.tile_y, 'group', c.poi_group, 'pois', c.pois
        )),
        '[]'::jsonb
    )
    from public.poi_cache c
    where c.tile_x between p_x1 and p_x2
      and c.tile_y between p_y1 and p_y2
      and c.poi_group = any(p_groups)
      and c.fetched_at > now() - interval '30 days';
$$;

-- Out of reach of visitors, signed in or not.
revoke all on public.quota_usage, public.poi_cache from public, anon, authenticated;
grant select, insert, update, delete on public.quota_usage, public.poi_cache to service_role;
revoke execute on function
    public.use_quota(text, integer, integer),
    public.read_poi_cache(integer, integer, integer, integer, text[])
    from public, anon, authenticated;
grant execute on function
    public.use_quota(text, integer, integer),
    public.read_poi_cache(integer, integer, integer, integer, text[])
    to service_role;
