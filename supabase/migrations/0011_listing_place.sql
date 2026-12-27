-- A listing seldom gives the address: how far from the one kept the housing can be, in meters.
-- Null for an address given by the person.
alter table public.housing_searches
    add column if not exists location_meters smallint check (location_meters between 1 and 1000);
