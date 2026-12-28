begin;
create table public.countr_bills (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (length(trim(title)) between 1 and 100),
 payload jsonb not null check (octet_length(payload::text)<=150000 and jsonb_typeof(payload)='object' and payload ? 'people' and jsonb_typeof(payload->'people')='array' and jsonb_array_length(payload->'people') between 1 and 30 and payload ? 'items' and jsonb_typeof(payload->'items')='array' and jsonb_array_length(payload->'items')<=100),
 created_at timestamptz not null default now()
);
create index on public.countr_bills(owner_id,created_at desc);
alter table public.countr_bills enable row level security;
revoke all on public.countr_bills from public,anon,authenticated;
grant select, delete, insert(title,payload), update(title,payload) on public.countr_bills to authenticated;
create policy private_records on public.countr_bills for all to authenticated
 using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.countr_groups (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (length(trim(title)) between 1 and 100),
 payload jsonb not null check (octet_length(payload::text)<=150000 and jsonb_typeof(payload)='object' and payload ? 'people' and jsonb_typeof(payload->'people')='array' and jsonb_array_length(payload->'people') between 1 and 30),
 created_at timestamptz not null default now()
);
create index on public.countr_groups(owner_id,created_at desc);
alter table public.countr_groups enable row level security;
revoke all on public.countr_groups from public,anon,authenticated;
grant select, delete, insert(title,payload), update(title,payload) on public.countr_groups to authenticated;
create policy private_records on public.countr_groups for all to authenticated
 using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

commit;
