-- Салбарын нийт дүн: менежерт бүх салбар, борлуулагчид зөвхөн өөрийн салбар.
-- report_data нь дотоод функц: p_branch = true бол салбарын, false бол борлуулагчийн өөрийн дүн.
create function public.report_data(p_period text, p_branch boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz constant text := 'Asia/Ulaanbaatar';
  v_today date := (now() at time zone v_tz)::date;
  v_from date; v_unit text := case when p_period in ('year', 'all') then 'month' else 'day' end; v_admin boolean := public.is_admin();
  v_branch int := (select branch_id from public.profiles where id = auth.uid());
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
        -- Салбарын дүнд хэн хэдийг зарсныг зөвхөн менежер ялгаж харна.
        case when p_branch and not v_admin then '' else coalesce(x.user_id::text, 'x:' || x.user_name) end as seller,
        case when p_branch and not v_admin then '' else coalesce(nullif(p.full_name, ''), x.user_name) end as seller_name
      from public.sales x
      join public.branches b on b.id = x.branch_id
      left join public.profiles p on p.id = x.user_id
      where x.status = 'done' and x.created_at >= (v_from::timestamp at time zone v_tz)
        and (v_admin or case when p_branch then x.branch_id = v_branch else x.user_id = auth.uid() end)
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

create or replace function public.sales_report(p_period text) returns jsonb
language sql stable security definer set search_path = '' as $$ select public.report_data(p_period, false); $$;
create function public.branch_report(p_period text) returns jsonb
language sql stable security definer set search_path = '' as $$ select public.report_data(p_period, true); $$;

revoke execute on function public.report_data(text, boolean), public.branch_report(text) from public, anon, authenticated;
grant execute on function public.branch_report(text) to authenticated;
