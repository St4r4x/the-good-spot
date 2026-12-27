-- To buy or to rent: what is only for the others is not shown.
-- Null for both, as for all the accounts created before.
alter table public.workplaces
    add column if not exists goal text check (goal in ('buy', 'rent'));
