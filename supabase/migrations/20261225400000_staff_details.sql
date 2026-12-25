-- Ажилтны хувийн мэдээлэл: зөвхөн өөрт нь болон менежерт харагдана. profiles-оос тусдаа тул бусад жагсаалтад дагаж ирэхгүй.
create table public.staff_details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birth_date date,
  gender text not null default '' check (gender in ('', 'male', 'female')),
  address text not null default '' check (length(address) <= 300),
  marital text not null default '' check (marital in ('', 'single', 'married', 'divorced', 'widowed')),
  family_size int check (family_size between 1 and 30),
  emergency text not null default '' check (length(emergency) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.staff_details enable row level security;
create policy "own or admin" on public.staff_details for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create function public.set_staff_details(
  p_user_id uuid, p_birth_date date, p_gender text, p_address text, p_marital text, p_family_size int, p_emergency text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_admin() or (public.is_staff() and p_user_id = auth.uid())) then
    raise exception 'Зөвхөн өөрийн мэдээллийг засна';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'Бүртгэл олдсонгүй'; end if;
  if p_birth_date > current_date - interval '14 years' or p_birth_date < current_date - interval '100 years' then
    raise exception 'Төрсөн огноо буруу байна';
  end if;
  insert into public.staff_details as d (user_id, birth_date, gender, address, marital, family_size, emergency)
  values (p_user_id, p_birth_date, p_gender, trim(p_address), p_marital, p_family_size, trim(p_emergency))
  on conflict (user_id) do update set birth_date = excluded.birth_date, gender = excluded.gender, address = excluded.address,
    marital = excluded.marital, family_size = excluded.family_size, emergency = excluded.emergency, updated_at = now();
end $$;

-- Нууц үгийг хэн ч уншиж чадахгүй (зөвхөн хэш хадгалагдана). Менежер шинийг өгнө, хуучин төхөөрөмжүүдээс гарна.
create function public.reset_password(p_user_id uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Зөвхөн менежер нууц үг солино'; end if;
  if p_user_id = auth.uid() then raise exception 'Өөрийн нууц үгийг эндээс солих боломжгүй'; end if;
  if length(coalesce(p_password, '')) < 8 or octet_length(p_password) > 72 then
    raise exception 'Нууц үг 8-аас доошгүй тэмдэгттэй, хэт урт биш байна';
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)) where id = p_user_id;
  if not found then raise exception 'Бүртгэл олдсонгүй'; end if;
  delete from auth.sessions where user_id = p_user_id;
  delete from public.login_attempts
  where name = (select lower(public.clean_name(full_name)) from public.profiles where id = p_user_id);
end $$;

revoke all on public.staff_details from public, anon, authenticated;
grant select on public.staff_details to authenticated;
revoke execute on function public.set_staff_details(uuid, date, text, text, text, int, text), public.reset_password(uuid, text)
  from public, anon, authenticated;
grant execute on function public.set_staff_details(uuid, date, text, text, text, int, text), public.reset_password(uuid, text) to authenticated;
