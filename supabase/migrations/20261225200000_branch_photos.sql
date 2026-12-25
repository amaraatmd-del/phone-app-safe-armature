-- Салбарын зураг. Тусдаа хүснэгтэд: жагсаалт 20 секунд тутам шинэчлэгдэхэд зураг дахин татагдахгүй.
-- photo_at өөрчлөгдсөн үед л апп шинэ зургийг татна.
alter table public.branches add column photo_at timestamptz;

create table public.branch_photos (
  branch_id int primary key references public.branches (id) on delete cascade,
  image text not null check (length(image) <= 500000 and image ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')
);
alter table public.branch_photos enable row level security;
create policy "staff" on public.branch_photos for select to authenticated using ((select public.is_staff()));

create function public.set_branch_photo(p_branch_id int, p_image text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_use_branch(p_branch_id) then raise exception 'Зөвхөн өөрийн салбарын зургийг солино'; end if;
  insert into public.branch_photos (branch_id, image) values (p_branch_id, p_image)
  on conflict (branch_id) do update set image = excluded.image;
  update public.branches set photo_at = clock_timestamp() where id = p_branch_id;
end $$;

revoke all on public.branch_photos from public, anon, authenticated;
grant select on public.branch_photos to authenticated;
revoke execute on function public.set_branch_photo(int, text) from public, anon, authenticated;
grant execute on function public.set_branch_photo(int, text) to authenticated;
