-- Имэйл хаягаар нэвтэрнэ (Supabase Auth шууд шалгаж, оролдлогын тоог хязгаарлана). Нэрээр нэвтрэх функц хэрэггүй болсон.
create or replace function public.reset_password(p_user_id uuid, p_password text) returns void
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
end $$;

drop function public.login_email(text, text);
drop table public.login_attempts;
drop index public.profiles_login_idx;
