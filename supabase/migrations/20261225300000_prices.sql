-- Үнэ: 1 метрийн төгрөг, НӨАТ-гүй. НӨАТ-тэй борлуулалтад 10% нэмэгдэнэ.
alter table public.products add column price_per_m numeric(12, 2) not null default 0 check (price_per_m >= 0);
update public.products p set price_per_m = v.price
from (values (6, 600), (7, 900), (8, 1300), (10, 1800), (12, 2300)) v(diameter, price)
where p.diameter_mm = v.diameter;

-- Зарсан үеийн үнэ, дүнг хадгална: үнэ хожим өөрчлөгдөхөд хуучин борлуулалт хөдлөхгүй.
alter table public.sale_items add column unit_price numeric(12, 2) not null default 0;
alter table public.sales
  add column vat boolean not null default false,
  add column amount numeric(14, 0) not null default 0,      -- НӨАТ-гүй дүн
  add column vat_amount numeric(14, 0) not null default 0;  -- НӨАТ

-- Үнэ нэмэгдэхээс өмнөх борлуулалтыг одоогийн үнээр, НӨАТ-гүй гэж бодно.
update public.sale_items i set unit_price = p.price_per_m from public.products p where p.id = i.product_id;
update public.sales s set amount = (select coalesce(round(sum(i.quantity * i.unit_price)), 0) from public.sale_items i where i.sale_id = s.id);

drop function public.record_sale(uuid, int, jsonb, text);
create function public.record_sale(
  p_request_key uuid, p_branch_id int, p_items jsonb, p_note text default '', p_vat boolean default false
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_item record; v_left numeric; v_diameter int; v_price numeric; v_amount numeric := 0;
begin
  if not public.can_use_branch(p_branch_id) then raise exception 'Зөвхөн өөрийн салбарт борлуулалт бүртгэнэ'; end if;
  if length(coalesce(p_note, '')) > 500 then raise exception 'Тайлбар хэт урт байна'; end if;
  if p_vat is null then raise exception 'НӨАТ-тэй эсэхийг сонгоно уу'; end if;

  insert into public.sales (request_key, user_id, user_name, branch_id, note, vat)
  values (p_request_key, auth.uid(), public.my_name(), p_branch_id, trim(coalesce(p_note, '')), p_vat)
  on conflict (request_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.sales where request_key = p_request_key and user_id = auth.uid();
    return v_id;
  end if;

  for v_item in select * from public.read_items(p_items) loop
    select s.quantity, p.diameter_mm, p.price_per_m into v_left, v_diameter, v_price
    from public.stock s join public.products p on p.id = s.product_id
    where s.branch_id = p_branch_id and s.product_id = v_item.item_product_id for update of s;
    if not found then raise exception 'Арматур олдсонгүй'; end if;
    if v_left < v_item.item_quantity then
      raise exception 'Ø% арматурын үлдэгдэл хүрэлцэхгүй байна', v_diameter;
    end if;
    update public.stock set quantity = quantity - v_item.item_quantity, updated_at = now()
    where branch_id = p_branch_id and product_id = v_item.item_product_id;
    insert into public.sale_items (sale_id, product_id, quantity, unit_price)
    values (v_id, v_item.item_product_id, v_item.item_quantity, v_price);
    v_amount := v_amount + v_item.item_quantity * v_price;
  end loop;
  update public.sales set amount = round(v_amount),
    vat_amount = case when p_vat then round(round(v_amount) * 0.1) else 0 end
  where id = v_id;
  return v_id;
end $$;

-- Тайлан: менежерт бүх борлуулагч, бусдад зөвхөн өөрийнх нь. Буцаасан борлуулалт орохгүй.
-- Өдрийг Улаанбаатарын цагаар тооцно. day, week (сүүлийн 7 хоног), month: өдрөөр; year: сараар бүлэглэнэ.
create function public.sales_report(p_period text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz constant text := 'Asia/Ulaanbaatar';
  v_today date := (now() at time zone v_tz)::date;
  v_from date; v_unit text := case when p_period = 'year' then 'month' else 'day' end; v_admin boolean := public.is_admin();
begin
  if not public.is_staff() then raise exception 'Тайлан харах эрхгүй байна'; end if;
  v_from := case p_period
    when 'day' then v_today when 'week' then v_today - 6
    when 'month' then date_trunc('month', v_today)::date when 'year' then date_trunc('year', v_today)::date end;
  if v_from is null then raise exception 'Хугацаа буруу байна'; end if;

  return (
    with s as (
      select x.id, x.amount, x.vat_amount, x.branch_id, b.name as branch_name,
        date_trunc(v_unit, x.created_at at time zone v_tz)::date as bucket,
        -- Бүртгэл нь хасагдсан хүний борлуулалт нэрээрээ үлдэнэ.
        coalesce(x.user_id::text, 'x:' || x.user_name) as seller,
        coalesce(nullif(p.full_name, ''), x.user_name) as seller_name
      from public.sales x
      join public.branches b on b.id = x.branch_id
      left join public.profiles p on p.id = x.user_id
      where x.status = 'done' and x.created_at >= (v_from::timestamp at time zone v_tz)
        and (v_admin or x.user_id = auth.uid())
    )
    select jsonb_build_object(
      'rows', coalesce((select jsonb_agg(r) from (
        select bucket, seller, seller_name as "sellerName", branch_id as "branchId", branch_name as "branchName",
          count(*) as count, sum(amount) as amount, sum(vat_amount) as "vatAmount"
        from s group by 1, 2, 3, 4, 5) r), '[]'),
      'items', coalesce((select jsonb_agg(r) from (
        select s.bucket, s.seller, i.product_id as "productId", p.diameter_mm as diameter, p.length_m as length, sum(i.quantity) as quantity
        from s join public.sale_items i on i.sale_id = s.id join public.products p on p.id = i.product_id
        group by 1, 2, 3, 4, 5) r), '[]'))
  );
end $$;

revoke execute on function public.record_sale(uuid, int, jsonb, text, boolean), public.sales_report(text)
  from public, anon, authenticated;
grant execute on function public.record_sale(uuid, int, jsonb, text, boolean), public.sales_report(text) to authenticated;
