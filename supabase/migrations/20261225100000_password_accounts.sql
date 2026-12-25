-- Овог нэр + нууц үгээр нэвтрэх, өөрөө бүртгүүлэх, профайл зураг, админ бүртгэл хасах.
alter table public.profiles add column email text not null default '';
update public.profiles p set email = coalesce(u.email, '') from auth.users u where u.id = p.id;

create function public.clean_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
$$;
create index profiles_login_idx on public.profiles (lower(public.clean_name(full_name)));

-- metadata-г хэрэглэгч өөрөө бичдэг тул эрх, салбарыг эндээс хэзээ ч авахгүй.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone, email)
  values (
    new.id,
    left(public.clean_name(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), 100),
    left(coalesce(new.phone, new.raw_user_meta_data ->> 'phone', ''), 20),
    coalesce(new.email, '')
  );
  return new;
end $$;

-- Профайл зураг (жижигрүүлсэн JPEG). Жагсаалт бүрт татагдахгүйн тулд тусдаа хүснэгт.
create table public.profile_photos (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  image text not null check (length(image) <= 80000 and image ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')
);
alter table public.profile_photos enable row level security;
create policy "own or admin" on public.profile_photos for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create function public.set_photo(p_image text) returns void
language sql security definer set search_path = '' as $$
  insert into public.profile_photos (user_id, image) values (auth.uid(), p_image)
  on conflict (user_id) do update set image = excluded.image;
$$;

-- Нэг нэр дээр 15 минутад 10 буруу оролдлого.
create table public.login_attempts (
  name text primary key,
  fails int not null,
  since timestamptz not null default now()
);
alter table public.login_attempts enable row level security;

-- Нэр, нууц үг хоёул зөв үед л имэйлийг буцаана; бусад тохиолдолд ялгаагүй null.
create function public.login_email(p_name text, p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_name text := lower(public.clean_name(p_name)); v_email text; v_fails int;
begin
  if v_name = '' or length(coalesce(p_password, '')) not between 1 and 72 then return null; end if;
  if not exists (select 1 from public.profiles where lower(public.clean_name(full_name)) = v_name) then return null; end if;

  -- Шалгахаас өмнө тоолно: зэрэг олон оролдлого мөрийн түгжээгээр дараалалд орно.
  insert into public.login_attempts as a (name, fails) values (v_name, 1)
  on conflict (name) do update set
    fails = case when a.since < now() - interval '15 minutes' then 1 else a.fails + 1 end,
    since = case when a.since < now() - interval '15 minutes' then now() else a.since end
  returning fails into v_fails;
  if v_fails > 10 then return null; end if;

  -- Ижил нэртэй хоёр хүн байвал нууц үг нь таарсныг авна.
  select u.email into v_email
  from public.profiles p join auth.users u on u.id = p.id
  where lower(public.clean_name(p.full_name)) = v_name and u.email is not null
    and u.encrypted_password <> '' and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)
  limit 1;
  if v_email is not null then delete from public.login_attempts where name = v_name; end if;
  return v_email;
end $$;

-- Борлуулалт, захиалгын түүх нэртэйгээ үлдэнэ (user_id нь null болно).
create function public.delete_staff(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Зөвхөн менежер бүртгэл хасна'; end if;
  if p_user_id = auth.uid() then raise exception 'Өөрийн бүртгэлийг хасах боломжгүй'; end if;
  delete from auth.users where id = p_user_id;
  if not found then raise exception 'Бүртгэл олдсонгүй'; end if;
end $$;

revoke all on public.profile_photos, public.login_attempts from public, anon, authenticated;
grant select on public.profile_photos to authenticated;
revoke execute on function public.clean_name(text), public.set_photo(text), public.login_email(text, text),
  public.delete_staff(uuid), public.handle_new_user() from public, anon, authenticated;
grant execute on function public.set_photo(text), public.delete_staff(uuid) to authenticated;
grant execute on function public.login_email(text, text) to anon, authenticated;
