-- Insurance: customers take out cover (policies) and lodge claims against it.
-- Claim evidence photos live in a private bucket at "<consumer_id>/<uuid>.jpg".
--
-- NOTE: premiums are calculated in the app (src/lib/insurance.ts) as indicative
-- quotes. Before going live, pricing + underwriting must come from the licensed
-- insurer / FSP you partner with, and claim status changes should only be made
-- by staff (service role) — customers can never approve their own claims.

-- ── Property & vehicle profiles ("My Home & Car") ──────────────────────────────
create table if not exists public.insured_assets (
  id            uuid primary key default gen_random_uuid(),
  consumer_id   uuid not null references auth.users(id) on delete cascade,
  kind          text not null check (kind in ('property', 'vehicle')),
  name          text not null,
  address       text,
  year          int,
  registration  text,
  odometer_km   int,
  created_at    timestamptz not null default now()
);
create index if not exists insured_assets_consumer_idx on public.insured_assets (consumer_id);

-- Service / maintenance records the customer adds (completed FIXA jobs are added automatically in the app).
create table if not exists public.asset_service_logs (
  id            uuid primary key default gen_random_uuid(),
  asset_id      uuid not null references public.insured_assets(id) on delete cascade,
  consumer_id   uuid not null references auth.users(id) on delete cascade,
  title         text not null,
  provider_name text,
  amount        numeric(12,2),
  service_date  date not null,
  odometer_km   int,
  created_at    timestamptz not null default now()
);
create index if not exists asset_service_logs_asset_idx on public.asset_service_logs (asset_id);

alter table public.insured_assets     enable row level security;
alter table public.asset_service_logs enable row level security;

drop policy if exists "assets_own" on public.insured_assets;
create policy "assets_own" on public.insured_assets
  for all to authenticated using (consumer_id = auth.uid()) with check (consumer_id = auth.uid());

drop policy if exists "service_logs_own" on public.asset_service_logs;
create policy "service_logs_own" on public.asset_service_logs
  for all to authenticated
  using (consumer_id = auth.uid())
  with check (
    consumer_id = auth.uid()
    and exists (select 1 from public.insured_assets a where a.id = asset_service_logs.asset_id and a.consumer_id = auth.uid())
  );

-- ── Policies ──────────────────────────────────────────────────────────────────
create table if not exists public.insurance_policies (
  id              uuid primary key default gen_random_uuid(),
  consumer_id     uuid not null references auth.users(id) on delete cascade,
  policy_number   text not null unique,
  product         text not null check (product in ('home_contents', 'buildings', 'vehicle', 'gadget', 'geyser')),
  item_description text not null,
  sum_insured     numeric(12,2) not null check (sum_insured > 0),
  excess          numeric(12,2) not null default 0,
  monthly_premium numeric(10,2) not null check (monthly_premium >= 0),
  status          text not null default 'active' check (status in ('active', 'cancelled', 'lapsed')),
  asset_id        uuid references public.insured_assets(id) on delete set null,
  start_date      date not null default current_date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists insurance_policies_consumer_idx on public.insurance_policies (consumer_id);
-- (for databases created from an earlier version of this file)
alter table public.insurance_policies add column if not exists asset_id uuid references public.insured_assets(id) on delete set null;

create table if not exists public.insurance_claims (
  id             uuid primary key default gen_random_uuid(),
  consumer_id    uuid not null references auth.users(id) on delete cascade,
  policy_id      uuid not null references public.insurance_policies(id) on delete cascade,
  claim_number   text not null unique,
  incident_type  text not null,
  incident_date  date not null,
  description    text not null,
  amount_claimed numeric(12,2) not null check (amount_claimed > 0),
  amount_approved numeric(12,2),
  photos         text[] not null default '{}',
  status         text not null default 'submitted'
                 check (status in ('submitted', 'in_review', 'approved', 'rejected', 'paid')),
  status_note    text,
  job_id         uuid references public.jobs(id) on delete set null, -- repair booked through FIXA
  contractor_id  uuid,          -- FIXA provider the customer picked for the repair
  contractor_name text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint insurance_claims_photos_max_6 check (cardinality(photos) <= 6)
);

create index if not exists insurance_claims_consumer_idx on public.insurance_claims (consumer_id);
alter table public.insurance_claims add column if not exists contractor_id uuid;
alter table public.insurance_claims add column if not exists contractor_name text;
create index if not exists insurance_claims_policy_idx   on public.insurance_claims (policy_id);

alter table public.insurance_policies enable row level security;
alter table public.insurance_claims   enable row level security;

-- Policies: customers see / create their own, and may only cancel them.
drop policy if exists "policies_select_own" on public.insurance_policies;
create policy "policies_select_own" on public.insurance_policies
  for select to authenticated using (consumer_id = auth.uid());

drop policy if exists "policies_insert_own" on public.insurance_policies;
create policy "policies_insert_own" on public.insurance_policies
  for insert to authenticated with check (
    consumer_id = auth.uid() and status = 'active'
    and (asset_id is null or exists (select 1 from public.insured_assets a where a.id = asset_id and a.consumer_id = auth.uid()))
  );

drop policy if exists "policies_cancel_own" on public.insurance_policies;
create policy "policies_cancel_own" on public.insurance_policies
  for update to authenticated
  using (consumer_id = auth.uid())
  with check (consumer_id = auth.uid() and status = 'cancelled');

-- Claims: customers see their own and can lodge one against their own active policy.
-- Status / amount_approved changes are left to staff via the service role.
drop policy if exists "claims_select_own" on public.insurance_claims;
create policy "claims_select_own" on public.insurance_claims
  for select to authenticated using (consumer_id = auth.uid());

drop policy if exists "claims_insert_own" on public.insurance_claims;
create policy "claims_insert_own" on public.insurance_claims
  for insert to authenticated
  with check (
    consumer_id = auth.uid()
    and status = 'submitted'
    and amount_approved is null
    and exists (
      select 1 from public.insurance_policies p
      where p.id = insurance_claims.policy_id
        and p.consumer_id = auth.uid()
        and p.status = 'active'
    )
  );

-- Keep updated_at fresh.
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;

drop trigger if exists insurance_policies_touch on public.insurance_policies;
create trigger insurance_policies_touch before update on public.insurance_policies
  for each row execute function public.touch_updated_at();

drop trigger if exists insurance_claims_touch on public.insurance_claims;
create trigger insurance_claims_touch before update on public.insurance_claims
  for each row execute function public.touch_updated_at();

-- Claim photos bucket (private).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('claim-photos', 'claim-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "claim_photos_insert_own" on storage.objects;
create policy "claim_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'claim-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "claim_photos_select_own" on storage.objects;
create policy "claim_photos_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'claim-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "claim_photos_delete_own" on storage.objects;
create policy "claim_photos_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'claim-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ── v2: customer feedback (Nov 2026) ──────────────────────────────────────────
-- Vehicle type, VIN and photos on vehicles; chosen excess + roadside assistance on
-- policies; claims are lodged without an amount (the assessor sets it afterwards).
alter table public.insured_assets add column if not exists vehicle_type text
  check (vehicle_type is null or vehicle_type in ('car', 'bakkie', 'motorcycle', 'caravan'));
alter table public.insured_assets add column if not exists vin text;
alter table public.insured_assets add column if not exists photos text[] not null default '{}';

alter table public.insurance_policies add column if not exists roadside_assistance boolean not null default false;

alter table public.insurance_claims alter column amount_claimed drop not null;
-- Damage estimate from the assessor (staff / service role only).
alter table public.insurance_claims add column if not exists assessed_amount numeric(12,2);

drop policy if exists "claims_insert_own" on public.insurance_claims;
create policy "claims_insert_own" on public.insurance_claims
  for insert to authenticated
  with check (
    consumer_id = auth.uid()
    and status = 'submitted'
    and amount_approved is null
    and assessed_amount is null
    and exists (
      select 1 from public.insurance_policies p
      where p.id = insurance_claims.policy_id
        and p.consumer_id = auth.uid()
        and p.status = 'active'
    )
  );

-- Vehicle photos bucket (private), "<consumer_id>/<uuid>.jpg".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('asset-photos', 'asset-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "asset_photos_insert_own" on storage.objects;
create policy "asset_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'asset-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "asset_photos_select_own" on storage.objects;
create policy "asset_photos_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'asset-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "asset_photos_delete_own" on storage.objects;
create policy "asset_photos_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'asset-photos' and (storage.foldername(name))[1] = auth.uid()::text);
