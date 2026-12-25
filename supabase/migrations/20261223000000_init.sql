-- Safe Armature (дотоод апп): салбар, үлдэгдэл, борлуулалт, нэмэлт захиалга.
-- Апп нь хүснэгтээс зөвхөн уншина; бүх өөрчлөлт доорх функцүүдээр дамжина.
-- Бүх тоо хэмжээ МЕТРЭЭР хадгалагдана. Боодол = метр / products.length_m.

create table public.branches (
  id int primary key,
  name text not null,
  address text not null default '',
  phone text not null default ''
);

-- 'new': нэвтэрсэн боловч менежер эрх өгөөгүй хүн, юу ч харахгүй.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'new' check (role in ('new', 'seller', 'admin')),
  branch_id int references public.branches (id),
  created_at timestamptz not null default now(),
  check (role <> 'seller' or branch_id is not null)
);

create table public.products (
  id int primary key,
  diameter_mm int not null unique,
  -- Нэг боодлын урт, метр
  length_m numeric(6, 2) not null check (length_m > 0)
);

create table public.stock (
  branch_id int not null references public.branches (id),
  product_id int not null references public.products (id),
  quantity numeric(12, 2) not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (branch_id, product_id)
);

-- request_key: сүлжээ тасарч дахин илгээхэд давхар бүртгэхээс сэргийлнэ.
create table public.sales (
  id bigint generated always as identity (start with 1001) primary key,
  request_key uuid not null unique,
  user_id uuid references public.profiles (id) on delete set null,
  user_name text not null,
  branch_id int not null references public.branches (id),
  status text not null default 'done' check (status in ('done', 'voided')),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index sales_branch_idx on public.sales (branch_id, created_at desc);

create table public.sale_items (
  sale_id bigint not null references public.sales (id) on delete cascade,
  product_id int not null references public.products (id),
  quantity numeric(12, 2) not null check (quantity > 0),
  primary key (sale_id, product_id)
);

create table public.orders (
  id bigint generated always as identity (start with 1001) primary key,
  request_key uuid not null unique,
  user_id uuid references public.profiles (id) on delete set null,
  user_name text not null,
  branch_id int not null references public.branches (id),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'received', 'rejected', 'cancelled')),
  note text not null default '',
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  received_at timestamptz
);
create index orders_branch_idx on public.orders (branch_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);

create table public.order_items (
  order_id bigint not null references public.orders (id) on delete cascade,
  product_id int not null references public.products (id),
  quantity numeric(12, 2) not null check (quantity > 0),
  primary key (order_id, product_id)
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.phone, '')
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('seller', 'admin'));
$$;

-- Менежер бүх салбарт, борлуулагч зөвхөн өөрийн салбарт ажиллана.
create function public.can_use_branch(p_branch_id int) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and (role = 'admin' or (role = 'seller' and branch_id = p_branch_id))
  );
$$;

-- p_items: [{"product_id": 1, "quantity": 24}, ...] (метр)
create function public.read_items(p_items jsonb)
returns table (item_product_id int, item_quantity numeric)
language plpgsql set search_path = '' as $$
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Арматур сонгоно уу';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as i(product_id int, quantity numeric)
    where i.product_id is null or i.quantity is null
      or not (round(i.quantity, 2) > 0 and i.quantity <= 1000000)
  ) then
    raise exception 'Тоо хэмжээ буруу байна';
  end if;
  return query
    select i.product_id, sum(round(i.quantity, 2))
    from jsonb_to_recordset(p_items) as i(product_id int, quantity numeric)
    group by i.product_id order by i.product_id;
end $$;

create function public.my_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(full_name, ''), nullif(phone, ''), 'Ажилтан')
  from public.profiles where id = auth.uid();
$$;

-- Борлуулалт бүртгэж, үлдэгдлээс нэг гүйлгээгээр хасна. Хүрэлцэхгүй бол юу ч өөрчлөгдөхгүй.
create function public.record_sale(p_request_key uuid, p_branch_id int, p_items jsonb, p_note text default '')
returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_item record; v_left numeric; v_diameter int;
begin
  if not public.can_use_branch(p_branch_id) then raise exception 'Зөвхөн өөрийн салбарт борлуулалт бүртгэнэ'; end if;
  if length(coalesce(p_note, '')) > 500 then raise exception 'Тайлбар хэт урт байна'; end if;

  insert into public.sales (request_key, user_id, user_name, branch_id, note)
  values (p_request_key, auth.uid(), public.my_name(), p_branch_id, trim(coalesce(p_note, '')))
  on conflict (request_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.sales where request_key = p_request_key and user_id = auth.uid();
    return v_id;
  end if;

  for v_item in select * from public.read_items(p_items) loop
    select s.quantity, p.diameter_mm into v_left, v_diameter
    from public.stock s join public.products p on p.id = s.product_id
    where s.branch_id = p_branch_id and s.product_id = v_item.item_product_id for update of s;
    if not found then raise exception 'Арматур олдсонгүй'; end if;
    if v_left < v_item.item_quantity then
      raise exception 'Ø% арматурын үлдэгдэл хүрэлцэхгүй байна', v_diameter;
    end if;
    update public.stock set quantity = quantity - v_item.item_quantity, updated_at = now()
    where branch_id = p_branch_id and product_id = v_item.item_product_id;
    insert into public.sale_items values (v_id, v_item.item_product_id, v_item.item_quantity);
  end loop;
  return v_id;
end $$;

-- Салбарын үлдэгдэлд нэмнэ (дотоод).
create function public.add_stock(p_branch_id int, p_product_id int, p_quantity numeric) returns void
language sql set search_path = '' as $$
  insert into public.stock as s (branch_id, product_id, quantity)
  values (p_branch_id, p_product_id, p_quantity)
  on conflict (branch_id, product_id)
  do update set quantity = s.quantity + excluded.quantity, updated_at = now();
$$;

create function public.void_sale(p_sale_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_branch int;
begin
  if not public.is_admin() then raise exception 'Зөвхөн менежер борлуулалт буцаана'; end if;
  update public.sales set status = 'voided' where id = p_sale_id and status = 'done'
  returning branch_id into v_branch;
  if not found then raise exception 'Энэ борлуулалтыг буцаах боломжгүй'; end if;
  perform public.add_stock(v_branch, i.product_id, i.quantity)
  from (select * from public.sale_items where sale_id = p_sale_id order by product_id) i;
end $$;

create function public.create_order(p_request_key uuid, p_branch_id int, p_items jsonb, p_note text default '')
returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if not public.can_use_branch(p_branch_id) then raise exception 'Зөвхөн өөрийн салбарт захиалга үүсгэнэ'; end if;
  if length(coalesce(p_note, '')) > 500 then raise exception 'Тайлбар хэт урт байна'; end if;
  insert into public.orders (request_key, user_id, user_name, branch_id, note)
  values (p_request_key, auth.uid(), public.my_name(), p_branch_id, trim(coalesce(p_note, '')))
  on conflict (request_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.orders where request_key = p_request_key and user_id = auth.uid();
    return v_id;
  end if;
  insert into public.order_items select v_id, i.* from public.read_items(p_items) i;
  return v_id;
end $$;

create function public.decide_order(p_order_id bigint, p_approve boolean, p_admin_note text default '')
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Зөвхөн менежер захиалга баталгаажуулна'; end if;
  if p_approve is null then raise exception 'Шийдвэрээ сонгоно уу'; end if;
  update public.orders set
    status = case when p_approve then 'approved' else 'rejected' end,
    admin_note = trim(coalesce(p_admin_note, '')), decided_at = now()
  where id = p_order_id and status = 'pending';
  if not found then raise exception 'Энэ захиалга аль хэдийн шийдэгдсэн байна'; end if;
end $$;

-- Ачаа салбарт ирэхэд үлдэгдэл нэмэгдэнэ.
create function public.receive_order(p_order_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_branch int;
begin
  update public.orders set status = 'received', received_at = now()
  where id = p_order_id and status = 'approved' and public.can_use_branch(branch_id)
  returning branch_id into v_branch;
  if not found then raise exception 'Энэ захиалгыг хүлээн авах боломжгүй'; end if;
  perform public.add_stock(v_branch, i.product_id, i.quantity)
  from (select * from public.order_items where order_id = p_order_id order by product_id) i;
end $$;

create function public.cancel_order(p_order_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'cancelled', decided_at = now()
  where id = p_order_id and status = 'pending' and user_id = auth.uid();
  if not found then raise exception 'Энэ захиалгыг цуцлах боломжгүй'; end if;
end $$;

create function public.set_stock(p_branch_id int, p_product_id int, p_quantity numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Зөвхөн менежер үлдэгдэл засна'; end if;
  if p_quantity is null or not (p_quantity >= 0 and p_quantity <= 1000000) then
    raise exception 'Тоо хэмжээ буруу байна';
  end if;
  insert into public.stock (branch_id, product_id, quantity)
  values (p_branch_id, p_product_id, p_quantity)
  on conflict (branch_id, product_id) do update set quantity = excluded.quantity, updated_at = now();
end $$;

create function public.set_staff(p_user_id uuid, p_full_name text, p_role text, p_branch_id int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Зөвхөн менежер ажилтны эрх өөрчилнө'; end if;
  if p_user_id = auth.uid() then raise exception 'Өөрийн эрхийг өөрчлөх боломжгүй'; end if;
  if p_role is null or p_role not in ('new', 'seller', 'admin') then raise exception 'Эрх буруу байна'; end if;
  if p_role = 'seller' and p_branch_id is null then raise exception 'Салбар сонгоно уу'; end if;
  if length(coalesce(p_full_name, '')) > 100 then raise exception 'Нэр хэт урт байна'; end if;
  update public.profiles set full_name = trim(coalesce(p_full_name, '')), role = p_role,
    branch_id = case when p_role = 'seller' then p_branch_id end
  where id = p_user_id;
  if not found then raise exception 'Ажилтан олдсонгүй'; end if;
end $$;

alter table public.profiles enable row level security;
alter table public.branches enable row level security;
alter table public.products enable row level security;
alter table public.stock enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "own or admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "staff" on public.branches for select to authenticated using ((select public.is_staff()));
create policy "staff" on public.products for select to authenticated using ((select public.is_staff()));
create policy "staff" on public.stock for select to authenticated using ((select public.is_staff()));
create policy "own branch or admin" on public.sales for select to authenticated using (public.can_use_branch(branch_id));
create policy "visible sale" on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id));
create policy "own branch or admin" on public.orders for select to authenticated using (public.can_use_branch(branch_id));
create policy "visible order" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

revoke all on all tables in schema public from public, anon, authenticated;
grant select on public.profiles, public.branches, public.products, public.stock,
  public.sales, public.sale_items, public.orders, public.order_items to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_staff(), public.can_use_branch(int),
  public.record_sale(uuid, int, jsonb, text), public.void_sale(bigint),
  public.create_order(uuid, int, jsonb, text), public.decide_order(bigint, boolean, text),
  public.receive_order(bigint), public.cancel_order(bigint), public.set_stock(int, int, numeric),
  public.set_staff(uuid, text, text, int) to authenticated;

-- Эхний өгөгдөл. Салбарын нэр, хаяг, утсыг Supabase > Table Editor дээр засна.
insert into public.branches (id, name)
select n, 'Салбар ' || n from generate_series(1, 8) n;

insert into public.products (id, diameter_mm, length_m)
values (1, 6, 200), (2, 7, 200), (3, 8, 100), (4, 10, 100), (5, 12, 50);

insert into public.stock (branch_id, product_id, quantity)
select b.id, p.id, 0 from public.branches b cross join public.products p;
