
-- ============= RFQ =============
create table public.rfq_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  rfq_number text not null unique,
  title text not null,
  requested_by uuid not null,
  status text not null default 'draft' check (status in ('draft','sent','closed','awarded','cancelled')),
  deadline timestamptz,
  currency text not null default 'DZD',
  notes text,
  awarded_quote_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_rfq_clinic on public.rfq_requests(clinic_id, status);

create table public.rfq_items (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfq_requests(id) on delete cascade,
  name text not null,
  sku text,
  quantity numeric not null default 1,
  unit text not null default 'unit',
  notes text,
  created_at timestamptz not null default now()
);
create index idx_rfq_items_rfq on public.rfq_items(rfq_id);

create table public.rfq_invitations (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfq_requests(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  access_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  status text not null default 'sent' check (status in ('sent','viewed','submitted','declined','expired')),
  sent_at timestamptz not null default now(),
  viewed_at timestamptz,
  responded_at timestamptz,
  unique (rfq_id, supplier_id)
);
create index idx_rfq_inv_rfq on public.rfq_invitations(rfq_id);

create table public.rfq_quotes (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfq_requests(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  invitation_id uuid references public.rfq_invitations(id) on delete set null,
  total numeric not null default 0,
  currency text not null default 'DZD',
  valid_until date,
  delivery_days int,
  status text not null default 'submitted' check (status in ('submitted','awarded','rejected','withdrawn')),
  notes text,
  submitted_at timestamptz not null default now(),
  unique (rfq_id, supplier_id)
);
create index idx_rfq_quotes_rfq on public.rfq_quotes(rfq_id);

create table public.rfq_quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.rfq_quotes(id) on delete cascade,
  rfq_item_id uuid not null references public.rfq_items(id) on delete cascade,
  unit_price numeric not null default 0,
  line_total numeric not null default 0,
  lead_time_days int,
  notes text
);
create index idx_rfq_qi_quote on public.rfq_quote_items(quote_id);

alter table public.rfq_requests
  add constraint rfq_awarded_quote_fk
  foreign key (awarded_quote_id) references public.rfq_quotes(id) on delete set null deferrable initially deferred;

create trigger trg_rfq_requests_updated before update on public.rfq_requests
  for each row execute function public.set_updated_at();

-- RLS RFQ
alter table public.rfq_requests enable row level security;
alter table public.rfq_items enable row level security;
alter table public.rfq_invitations enable row level security;
alter table public.rfq_quotes enable row level security;
alter table public.rfq_quote_items enable row level security;

create policy "rfq_clinic_select" on public.rfq_requests for select to authenticated
  using (is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
create policy "rfq_clinic_write" on public.rfq_requests for all to authenticated
  using (is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role))
  with check (is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));

create policy "rfq_items_select" on public.rfq_items for select to authenticated
  using (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'staff'::clinic_member_role)));
create policy "rfq_items_write" on public.rfq_items for all to authenticated
  using (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)))
  with check (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)));

create policy "rfq_inv_select" on public.rfq_invitations for select to authenticated
  using (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'staff'::clinic_member_role)));
create policy "rfq_inv_write" on public.rfq_invitations for all to authenticated
  using (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)))
  with check (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)));

create policy "rfq_quotes_select" on public.rfq_quotes for select to authenticated
  using (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'staff'::clinic_member_role)));
create policy "rfq_quotes_admin" on public.rfq_quotes for all to authenticated
  using (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)))
  with check (exists (select 1 from public.rfq_requests r where r.id = rfq_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)));

create policy "rfq_qi_select" on public.rfq_quote_items for select to authenticated
  using (exists (select 1 from public.rfq_quotes q join public.rfq_requests r on r.id = q.rfq_id where q.id = quote_id and is_clinic_member(r.clinic_id, auth.uid(), 'staff'::clinic_member_role)));
create policy "rfq_qi_write" on public.rfq_quote_items for all to authenticated
  using (exists (select 1 from public.rfq_quotes q join public.rfq_requests r on r.id = q.rfq_id where q.id = quote_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)))
  with check (exists (select 1 from public.rfq_quotes q join public.rfq_requests r on r.id = q.rfq_id where q.id = quote_id and is_clinic_member(r.clinic_id, auth.uid(), 'manager'::clinic_member_role)));

-- ============= LOTS / MOVEMENTS =============
create table public.inventory_lots (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.clinic_inventory(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  lot_number text not null,
  expiry_date date,
  quantity numeric not null default 0,
  unit_cost numeric not null default 0,
  currency text not null default 'DZD',
  supplier_id uuid references public.suppliers(id) on delete set null,
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  received_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (inventory_id, lot_number)
);
create index idx_lots_inv on public.inventory_lots(inventory_id);
create index idx_lots_expiry on public.inventory_lots(expiry_date) where quantity > 0;
create trigger trg_inventory_lots_updated before update on public.inventory_lots
  for each row execute function public.set_updated_at();

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.clinic_inventory(id) on delete cascade,
  lot_id uuid references public.inventory_lots(id) on delete set null,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  movement_type text not null check (movement_type in ('in','out','adjust','expire','transfer')),
  quantity numeric not null,
  reason text,
  ref_type text,
  ref_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index idx_mov_inv on public.inventory_movements(inventory_id, created_at desc);
create index idx_mov_clinic on public.inventory_movements(clinic_id, created_at desc);

alter table public.inventory_lots enable row level security;
alter table public.inventory_movements enable row level security;

create policy "lots_select" on public.inventory_lots for select to authenticated
  using (is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
create policy "lots_write" on public.inventory_lots for all to authenticated
  using (is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role))
  with check (is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));

create policy "mov_select" on public.inventory_movements for select to authenticated
  using (is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
create policy "mov_insert" on public.inventory_movements for insert to authenticated
  with check (is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));

-- Recompute clinic_inventory.quantity from active lots
create or replace function public.recompute_inventory_quantity(_inv uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _q numeric;
begin
  select coalesce(sum(quantity),0) into _q from public.inventory_lots where inventory_id = _inv;
  update public.clinic_inventory set quantity = _q where id = _inv;
end $$;

create or replace function public.trg_lots_recompute()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_inventory_quantity(old.inventory_id);
    return old;
  else
    perform public.recompute_inventory_quantity(new.inventory_id);
    return new;
  end if;
end $$;

create trigger trg_lots_recompute_aiud
  after insert or update or delete on public.inventory_lots
  for each row execute function public.trg_lots_recompute();

-- ============= ALERTS =============
create or replace function public.trg_inventory_low_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.active and new.min_quantity > 0 and new.quantity <= new.min_quantity then
    insert into public.inventory_alerts (clinic_id, inventory_id, alert_type, severity, message)
    values (
      new.clinic_id, new.id, 'low_stock',
      case when new.quantity = 0 then 'critical' else 'warning' end,
      'Stock bas: ' || new.name || ' (' || new.quantity || ' ' || new.unit || ' restant)'
    )
    on conflict (inventory_id, alert_type) where acknowledged = false do nothing;
  end if;
  return new;
end $$;

drop trigger if exists trg_inventory_low_stock_au on public.clinic_inventory;
create trigger trg_inventory_low_stock_au
  after insert or update of quantity, min_quantity, active on public.clinic_inventory
  for each row execute function public.trg_inventory_low_stock();

create or replace function public.scan_inventory_expiry()
returns int language plpgsql security definer set search_path = public as $$
declare _n int := 0;
begin
  -- Expired lots: mark and alert
  insert into public.inventory_alerts (clinic_id, inventory_id, alert_type, severity, message)
  select distinct l.clinic_id, l.inventory_id, 'expired', 'critical',
         'Lot ' || l.lot_number || ' périmé (' || l.expiry_date || ')'
  from public.inventory_lots l
  where l.expiry_date is not null and l.expiry_date < current_date and l.quantity > 0
  on conflict (inventory_id, alert_type) where acknowledged = false do nothing;
  get diagnostics _n = row_count;

  -- Expiring soon (within 30 days)
  insert into public.inventory_alerts (clinic_id, inventory_id, alert_type, severity, message)
  select distinct l.clinic_id, l.inventory_id, 'expiring_soon', 'warning',
         'Lot ' || l.lot_number || ' expire le ' || l.expiry_date
  from public.inventory_lots l
  where l.expiry_date is not null
    and l.expiry_date >= current_date
    and l.expiry_date <= current_date + interval '30 days'
    and l.quantity > 0
  on conflict (inventory_id, alert_type) where acknowledged = false do nothing;

  return _n;
end $$;

-- RFQ number generator helper
create sequence if not exists rfq_seq;
create or replace function public.generate_rfq_number()
returns text language sql as $$
  select 'RFQ-' || to_char(now(), 'YYYYMM') || '-' || lpad(nextval('rfq_seq')::text, 5, '0')
$$;
