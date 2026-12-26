-- A new flat is compared with new ones, and does not give right to the same aids.
alter table public.housing_searches
    add column if not exists is_new boolean not null default false;

-- What decides which aids to buy a home someone can have, asked once for all the housings.
create table if not exists public.buyer_answers (
    user_id uuid primary key references auth.users (id) on delete cascade,
    -- In the housing. 8 also stands for more.
    people smallint not null check (people between 1 and 8),
    -- When they last owned the home they lived in, whenever they bought it.
    last_owned text not null
        check (last_owned in ('still', 'recently', 'over_2_years', 'over_10_years')),
    -- A few cases for which owning a home recently does not matter.
    is_exempt boolean not null,
    -- Their taxable income, added up, in euros.
    income integer not null check (income between 0 and 10000000),
    is_private_employee boolean not null,
    is_social_tenant boolean not null
);

alter table public.buyer_answers enable row level security;
drop policy if exists buyer_answers_own on public.buyer_answers;
create policy buyer_answers_own on public.buyer_answers
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
revoke all on public.buyer_answers from public, anon, authenticated;
grant select, insert, update, delete on public.buyer_answers to authenticated, service_role;
