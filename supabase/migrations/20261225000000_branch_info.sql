-- Салбарын карт: цагийн хуваарь, борлуулагчийн нэр, менежер аппаас мэдээлэл засах.
alter table public.branches add column hours text not null default '';

-- profiles-ийг ажилтан бүр уншиж чаддаггүй тул зөвхөн салбар, нэрийг нь гаргана (утас, эрх биш).
create function public.branch_sellers() returns table (branch_id int, seller_name text)
language sql stable security definer set search_path = '' as $$
  select p.branch_id, coalesce(nullif(p.full_name, ''), 'Нэргүй')
  from public.profiles p
  where p.role = 'seller' and public.is_staff()
  order by p.branch_id, p.created_at;
$$;

create function public.set_branch(p_branch_id int, p_name text, p_address text, p_phone text, p_hours text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Зөвхөн менежер салбарын мэдээлэл засна'; end if;
  if trim(coalesce(p_name, '')) = '' then raise exception 'Салбарын нэр оруулна уу'; end if;
  if length(p_name) > 100 or length(coalesce(p_address, '')) > 300
    or length(coalesce(p_phone, '')) > 50 or length(coalesce(p_hours, '')) > 200 then
    raise exception 'Мэдээлэл хэт урт байна';
  end if;
  update public.branches set name = trim(p_name), address = trim(coalesce(p_address, '')),
    phone = trim(coalesce(p_phone, '')), hours = trim(coalesce(p_hours, ''))
  where id = p_branch_id;
  if not found then raise exception 'Салбар олдсонгүй'; end if;
end $$;

revoke execute on function public.branch_sellers(), public.set_branch(int, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.branch_sellers(), public.set_branch(int, text, text, text, text) to authenticated;
