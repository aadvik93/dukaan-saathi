create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  shop_name text not null default 'Meri Dukaan',
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  phone text not null default '',
  created_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  type text not null check (type in ('credit', 'payment')),
  amount numeric(12, 2) not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index customers_owner_name_idx on public.customers (owner_id, name);
create index transactions_owner_created_idx on public.transactions (owner_id, created_at desc);
create index transactions_customer_idx on public.transactions (customer_id, created_at desc);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, shop_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'shop_name'), ''), 'Meri Dukaan')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.transactions enable row level security;

create policy "Users read their own profile"
  on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Users update their own profile"
  on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Owners manage their customers"
  on public.customers for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Owners manage their transactions"
  on public.transactions for all to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.owner_id = (select auth.uid())
    )
  )
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.owner_id = (select auth.uid())
    )
  );

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

create or replace view public.customer_balances
with (security_invoker = true)
as
select
  c.id as customer_id,
  c.owner_id,
  coalesce(sum(case when t.type = 'credit' then t.amount else -t.amount end), 0)::numeric(12, 2) as balance
from public.customers c
left join public.transactions t on t.customer_id = c.id
group by c.id, c.owner_id;

grant select on public.customer_balances to authenticated;
