-- 대나무숲: 익명 외침(글·목소리), 이모지, 신고.
-- 표는 모두 잠가 두고(RLS, 정책 없음) 아래 함수로만 읽고 써요.
create table public.bam_config (k text primary key, v text not null);
insert into public.bam_config values
  ('salt', encode(extensions.gen_random_bytes(16),'hex')),
  ('admin_key', encode(extensions.gen_random_bytes(16),'hex'));

create table public.bam_posts (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 1 and 80),
  has_voice boolean not null default false,
  owner text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index bam_posts_feed on public.bam_posts (created_at desc, id desc) where not hidden;
create table public.bam_voices (
  post_id uuid primary key references public.bam_posts(id) on delete cascade,
  b64 text not null check (length(b64) <= 262144)
);
create table public.bam_reactions (
  post_id uuid not null references public.bam_posts(id) on delete cascade,
  owner text not null,
  emoji text not null check (emoji in ('like','sad','angry','laugh','hug')),
  primary key (post_id, owner, emoji)
);
create table public.bam_reports (
  post_id uuid not null references public.bam_posts(id) on delete cascade,
  who text not null,
  at timestamptz not null default now(),
  primary key (post_id, who)
);
create table public.bam_throttle (who text not null, kind text not null, at timestamptz not null default now());
create index bam_throttle_i on public.bam_throttle (who, kind, at);

alter table public.bam_config enable row level security;
alter table public.bam_posts enable row level security;
alter table public.bam_voices enable row level security;
alter table public.bam_reactions enable row level security;
alter table public.bam_reports enable row level security;
alter table public.bam_throttle enable row level security;
revoke all on public.bam_config, public.bam_posts, public.bam_voices, public.bam_reactions, public.bam_reports, public.bam_throttle from anon, authenticated;

-- 기기 번호와 접속 주소는 원래 값 대신 되돌릴 수 없는 해시로만 다뤄요.
create function public.bam_hash(p text) returns text language sql stable security definer set search_path = '' as $$
  select encode(extensions.digest((select v from public.bam_config where k='salt') || coalesce(p,''), 'sha256'), 'hex')
$$;
create function public.bam_ip() returns text language plpgsql stable security definer set search_path = '' as $$
declare h json;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  return public.bam_hash('ip:' || coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), 'none'));
end $$;
create function public.bam_dev(p_dev text) returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if p_dev is null or length(p_dev) not between 20 and 64 then raise exception 'bad_device'; end if;
  return public.bam_hash('dev:' || p_dev);
end $$;
create function public.bam_limit(p_who text, p_kind text, p_max int, p_win interval) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.bam_throttle where at < now() - interval '1 day';
  if (select count(*) from public.bam_throttle where who = p_who and kind = p_kind and at > now() - p_win) >= p_max then
    raise exception 'too_fast';
  end if;
  insert into public.bam_throttle(who, kind) values (p_who, p_kind);
end $$;

create function public.bam_post(p_dev text, p_body text, p_voice text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare o text := public.bam_dev(p_dev); b text := btrim(regexp_replace(coalesce(p_body,''), '\s+', ' ', 'g')); n uuid;
begin
  if char_length(b) not between 1 and 80 then raise exception 'bad_text'; end if;
  if b ~ '\d{2,4}[-. ]?\d{3,4}[-. ]?\d{4}' or b ~* '(https?:|www\.|@[a-z0-9])' then raise exception 'personal_info'; end if;
  if p_voice is not null and (length(p_voice) > 262144 or p_voice !~ '^[A-Za-z0-9+/]+=*$') then raise exception 'bad_voice'; end if;
  perform public.bam_limit(o, 'post', 5, interval '10 minutes');
  perform public.bam_limit(public.bam_ip(), 'post_ip', 20, interval '10 minutes');
  insert into public.bam_posts(body, has_voice, owner) values (b, p_voice is not null, o) returning id into n;
  if p_voice is not null then
    insert into public.bam_voices values (n, p_voice);
    -- 저장 공간 보호: 목소리는 최근 1000개까지만 두고, 오래된 외침은 글만 남겨요.
    with old as (
      delete from public.bam_voices where post_id in (
        select id from public.bam_posts where has_voice order by created_at desc, id desc offset 1000
      ) returning post_id
    ) update public.bam_posts p set has_voice = false from old where p.id = old.post_id;
  end if;
  return n;
end $$;

create function public.bam_feed(p_dev text, p_before timestamptz default null, p_before_id uuid default null) returns json language plpgsql stable security definer set search_path = '' as $$
declare o text := public.bam_dev(p_dev);
begin
  return (select coalesce(json_agg(r), '[]'::json) from (
    select p.id, p.body, p.has_voice, p.created_at, p.owner = o as mine,
      (select coalesce(json_object_agg(x.emoji, x.n), '{}'::json) from (select emoji, count(*) n from public.bam_reactions where post_id = p.id group by emoji) x) as counts,
      (select coalesce(json_agg(emoji), '[]'::json) from public.bam_reactions where post_id = p.id and owner = o) as my
    from public.bam_posts p
    where not p.hidden and (p_before is null or (p.created_at, p.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
    order by p.created_at desc, p.id desc limit 10) r);
end $$;

create function public.bam_voice(p_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select v.b64 from public.bam_voices v join public.bam_posts p on p.id = v.post_id where v.post_id = p_id and not p.hidden
$$;

create function public.bam_react(p_dev text, p_id uuid, p_emoji text, p_on boolean) returns json language plpgsql security definer set search_path = '' as $$
declare o text := public.bam_dev(p_dev);
begin
  perform public.bam_limit(public.bam_ip(), 'react', 120, interval '1 minute');
  if not exists (select 1 from public.bam_posts where id = p_id and not hidden) then raise exception 'gone'; end if;
  if p_on then insert into public.bam_reactions values (p_id, o, p_emoji) on conflict do nothing;
  else delete from public.bam_reactions where post_id = p_id and owner = o and emoji = p_emoji; end if;
  return (select coalesce(json_object_agg(x.emoji, x.n), '{}'::json) from (select emoji, count(*) n from public.bam_reactions where post_id = p_id group by emoji) x);
end $$;

-- 서로 다른 세 곳에서 신고하면 자동으로 숨겨요.
create function public.bam_report(p_dev text, p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.bam_dev(p_dev);
  perform public.bam_limit(public.bam_ip(), 'report', 20, interval '1 hour');
  insert into public.bam_reports(post_id, who) select id, public.bam_ip() from public.bam_posts where id = p_id on conflict do nothing;
  if (select count(*) from public.bam_reports where post_id = p_id) >= 3 then update public.bam_posts set hidden = true where id = p_id; end if;
end $$;

-- 글쓴이 본인 또는 관리 열쇠가 있는 사람만 지울 수 있어요.
create function public.bam_delete(p_dev text, p_id uuid, p_key text default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare o text := public.bam_dev(p_dev);
begin
  delete from public.bam_posts where id = p_id and (owner = o or p_key = (select v from public.bam_config where k = 'admin_key'));
  return found;
end $$;

revoke execute on function public.bam_hash(text), public.bam_ip(), public.bam_dev(text), public.bam_limit(text,text,int,interval) from public, anon, authenticated;
revoke execute on function public.bam_post(text,text,text), public.bam_feed(text,timestamptz,uuid), public.bam_voice(uuid), public.bam_react(text,uuid,text,boolean), public.bam_report(text,uuid), public.bam_delete(text,uuid,text) from public;
grant execute on function public.bam_post(text,text,text), public.bam_feed(text,timestamptz,uuid), public.bam_voice(uuid), public.bam_react(text,uuid,text,boolean), public.bam_report(text,uuid), public.bam_delete(text,uuid,text) to anon, authenticated;

-- 글로 바꾸기(bam-stt 함수)만 쓰는 문지기: 기기·주소별, 하루 전체 횟수를 막아 요금이 튀지 않게 해요.
create function public.bam_stt_gate(p_dev text, p_ip text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.bam_limit(public.bam_dev(p_dev), 'stt', 15, interval '10 minutes');
  perform public.bam_limit(public.bam_hash('ip:' || coalesce(p_ip, 'none')), 'stt_ip', 40, interval '10 minutes');
  perform public.bam_limit('all', 'stt_day', 1000, interval '1 day');
end $$;
revoke execute on function public.bam_stt_gate(text,text) from public, anon, authenticated;
grant execute on function public.bam_stt_gate(text,text) to service_role;
