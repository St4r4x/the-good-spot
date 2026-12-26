-- Replaces poi_cache_tiles: one row per tile and per group, so that a group can
-- be fetched without the others. Nothing is lost but a cache, which refills itself.
drop table if exists poi_cache_tiles;

create table if not exists poi_cache (
    tile_x integer not null,
    tile_y integer not null,
    poi_group text not null,
    pois jsonb not null,
    fetched_at timestamptz not null default now(),
    primary key (tile_x, tile_y, poi_group)
);

-- Only the backend uses it, as the owner of the table. Without this, Supabase
-- would let any visitor read and write it through its public API.
alter table poi_cache enable row level security;
