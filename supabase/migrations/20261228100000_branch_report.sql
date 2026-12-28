-- Салбарын тайлан: бүх хугацааны дүн ('all', сараар бүлэглэнэ), арматурын мөрд салбар нэмэгдэв. Эрхийн дүрэм хэвээр.
create or replace function public.sales_report(p_period text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz constant text := 'Asia/Ulaanbaatar';
  v_today date := (now() at time zone v_tz)::date;
  v_from date; v_unit text := case when p_period in ('year', 'all') then 'month' else 'day' end; v_admin boolean := public.is_admin();
begin
  if not public.is_staff() then raise exception 'Тайлан харах эрхгүй байна'; end if;
  v_from := case p_period
    when 'day' then v_today when 'week' then v_today - 6
    when 'month' then date_trunc('month', v_today)::date when 'year' then date_trunc('year', v_today)::date
    when 'all' then date '2000-01-01' end;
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
        select s.bucket, s.seller, s.branch_id as "branchId", i.product_id as "productId", p.diameter_mm as diameter, p.length_m as length, sum(i.quantity) as quantity
        from s join public.sale_items i on i.sale_id = s.id join public.products p on p.id = i.product_id
        group by 1, 2, 3, 4, 5, 6) r), '[]'))
  );
end $$;
