-- Some conditions are only about those who borrow, and the savings limit the loan without interest.
-- Null in both: not asked yet, for the answers given before.
alter table public.buyer_answers
    -- Someone who will live there can pay a part without borrowing.
    add column if not exists is_single_borrower boolean,
    -- What they pay without a loan, on top of the fees, in euros.
    add column if not exists savings integer check (savings between 0 and 10000000);
