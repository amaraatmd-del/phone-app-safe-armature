-- Чат: борлуулагч бүр менежертэйгээ нэг яриатай. Яриаг тухайн борлуулагч болон менежерүүд л харна.
create function public.can_chat(p_seller text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (public.is_staff() and p_seller = auth.uid()::text);
$$;

create table public.chat_messages (
  id bigint generated always as identity primary key,
  request_key uuid not null unique,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  sender_name text not null,
  body text not null default '' check (length(body) <= 2000),
  media_path text,
  media_type text check (media_type in ('image', 'video')),
  created_at timestamptz not null default now(),
  check ((media_path is null) = (media_type is null)),
  check (body <> '' or media_path is not null)
);
create index chat_messages_thread_idx on public.chat_messages (seller_id, id desc);
alter table public.chat_messages enable row level security;
create policy "own thread or admin" on public.chat_messages for select to authenticated using (public.can_chat(seller_id::text));

create table public.chat_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  last_id bigint not null,
  primary key (user_id, seller_id)
);
alter table public.chat_reads enable row level security;

create function public.send_message(p_request_key uuid, p_seller_id uuid, p_body text, p_media_path text, p_media_type text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_chat(p_seller_id::text) then raise exception 'Энэ чатад бичих эрхгүй байна'; end if;
  if not exists (select 1 from public.profiles where id = p_seller_id) then raise exception 'Бүртгэл олдсонгүй'; end if;
  if trim(coalesce(p_body, '')) = '' and p_media_path is null then raise exception 'Мессеж хоосон байна'; end if;
  if p_media_path is not null and (split_part(p_media_path, '/', 1) <> p_seller_id::text
    or not exists (select 1 from storage.objects where bucket_id = 'chat' and name = p_media_path)) then
    raise exception 'Файл олдсонгүй';
  end if;
  insert into public.chat_messages (request_key, seller_id, sender_id, sender_name, body, media_path, media_type)
  select p_request_key, p_seller_id, p.id, p.full_name, trim(coalesce(p_body, '')), p_media_path, p_media_type
  from public.profiles p where p.id = auth.uid()
  on conflict (request_key) do nothing;
end $$;

create function public.mark_read(p_seller_id uuid, p_last_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_chat(p_seller_id::text) then raise exception 'Энэ чатыг харах эрхгүй байна'; end if;
  insert into public.chat_reads as r (user_id, seller_id, last_id) values (auth.uid(), p_seller_id, p_last_id)
  on conflict (user_id, seller_id) do update set last_id = greatest(r.last_id, excluded.last_id);
end $$;

-- Ярианы жагсаалт: менежерт бүх борлуулагч, борлуулагчид зөвхөн өөрийнх нь.
-- Уншаагүй: менежерт борлуулагчийн бичсэн, борлуулагчид бусдын бичсэн мессеж.
create function public.chat_threads()
returns table (seller_id uuid, seller_name text, branch_name text, last_body text, last_type text, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, coalesce(b.name, ''), coalesce(m.body, ''), m.media_type, m.created_at,
    (select count(*) from public.chat_messages u
     where u.seller_id = p.id and u.id > coalesce(r.last_id, 0)
       and case when p.id = auth.uid() then u.sender_id is distinct from p.id else u.sender_id = p.id end)
  from public.profiles p
  left join public.branches b on b.id = p.branch_id
  left join public.chat_reads r on r.user_id = auth.uid() and r.seller_id = p.id
  left join lateral (select * from public.chat_messages x where x.seller_id = p.id order by x.id desc limit 1) m on true
  where p.role = 'seller' and public.can_chat(p.id::text)
  order by m.created_at desc nulls last, p.full_name;
$$;

-- Зураг, бичлэг: нийтэд хаалттай сан, файлын зам "<борлуулагчийн id>/<нэр>".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 52428800, array['image/jpeg', 'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp']);
create policy "chat read" on storage.objects for select to authenticated
  using (bucket_id = 'chat' and public.can_chat(split_part(name, '/', 1)));
create policy "chat upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.can_chat(split_part(name, '/', 1)));
create policy "chat admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'chat' and public.is_admin());

revoke all on public.chat_messages, public.chat_reads from public, anon, authenticated;
grant select on public.chat_messages to authenticated;
revoke execute on function public.can_chat(text), public.send_message(uuid, uuid, text, text, text), public.mark_read(uuid, bigint), public.chat_threads()
  from public, anon, authenticated;
grant execute on function public.can_chat(text), public.send_message(uuid, uuid, text, text, text), public.mark_read(uuid, bigint), public.chat_threads()
  to authenticated;
