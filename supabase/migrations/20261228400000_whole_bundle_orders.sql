-- Ачаа бүтэн боодлоор ирдэг тул бүтэн боодол биш захиалгыг хүлээж авахгүй. Өмнөх захиалгуудад нөлөөлөхгүй.
create or replace function public.create_order(p_request_key uuid, p_branch_id int, p_items jsonb, p_note text default '')
returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_part record;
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
  select p.diameter_mm, p.length_m into v_part
  from public.read_items(p_items) i join public.products p on p.id = i.item_product_id
  where i.item_quantity % p.length_m <> 0 order by p.diameter_mm limit 1;
  if found then
    raise exception 'Ø% арматурыг зөвхөн бүтэн боодлоор захиална: 1 боодол = % м', v_part.diameter_mm, trim_scale(v_part.length_m::numeric);
  end if;
  insert into public.order_items select v_id, i.* from public.read_items(p_items) i;
  return v_id;
end $$;
