begin;
create table public.phone_verifications (
 user_id uuid primary key references auth.users(id) on delete cascade,
 phone_hash text not null unique check (phone_hash ~ '^[a-f0-9]{64}$'),
 verified_at timestamptz not null default now(),
 is_test boolean not null default false
);
create table public.phone_challenges (
 user_id uuid primary key references auth.users(id) on delete cascade,
 phone_hash text not null,
 code_hash text not null,
 expires_at timestamptz not null,
 attempts integer not null default 0,
 is_test boolean not null
);
create table public.phone_send_limits (key text primary key, window_at timestamptz not null, sent integer not null, last_sent timestamptz not null);
alter table public.phone_verifications enable row level security;
alter table public.phone_challenges enable row level security;
alter table public.phone_send_limits enable row level security;
revoke all on public.phone_verifications, public.phone_challenges, public.phone_send_limits from anon, authenticated;
grant all on public.phone_verifications, public.phone_challenges, public.phone_send_limits to service_role;

create function public.my_phone_verified() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.phone_verifications where user_id=auth.uid() and not is_test);
$$;
revoke all on function public.my_phone_verified() from public, anon;
grant execute on function public.my_phone_verified() to authenticated;

-- Serialized counters survive retries and multiple Workers instances. No phone plaintext stored.
create function public.begin_phone_challenge(p_user uuid,p_phone text,p_code text,p_test boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare k text; r public.phone_send_limits;
begin
 if p_phone !~ '^[a-f0-9]{64}$' or p_code !~ '^[a-f0-9]{64}$' then raise exception 'invalid hash'; end if;
 perform pg_advisory_xact_lock(74632,61);
 foreach k in array array['phone:'||p_phone,'user:'||p_user::text] loop
  select * into r from public.phone_send_limits where key=k;
  if found and r.window_at>now()-interval '1 hour' and (r.sent>=5 or r.last_sent>now()-interval '60 seconds') then return false; end if;
 end loop;
 foreach k in array array['phone:'||p_phone,'user:'||p_user::text] loop
  insert into public.phone_send_limits values(k,now(),1,now())
   on conflict(key) do update set last_sent=now(),sent=case when phone_send_limits.window_at<now()-interval '1 hour' then 1 else phone_send_limits.sent+1 end,
   window_at=case when phone_send_limits.window_at<now()-interval '1 hour' then now() else phone_send_limits.window_at end;
 end loop;
 insert into public.phone_challenges values(p_user,p_phone,p_code,now()+interval '5 minutes',0,p_test)
 on conflict(user_id) do update set phone_hash=excluded.phone_hash,code_hash=excluded.code_hash,expires_at=excluded.expires_at,attempts=0,is_test=excluded.is_test;
 return true;
end; $$;
create function public.finish_phone_challenge(p_user uuid,p_code text) returns boolean
language plpgsql security definer set search_path='' as $$
declare c public.phone_challenges;
begin
 select * into c from public.phone_challenges where user_id=p_user for update;
 if not found or c.expires_at<=now() or c.attempts>=5 or p_code is null then return false; end if;
 update public.phone_challenges set attempts=attempts+1 where user_id=p_user;
 if c.code_hash<>p_code then return false; end if;
 -- The unique constraint arbitrates concurrent claims for one number.
 begin
 insert into public.phone_verifications values(p_user,c.phone_hash,now(),c.is_test)
 on conflict(user_id) do update set phone_hash=excluded.phone_hash,verified_at=excluded.verified_at,is_test=excluded.is_test;
 exception when unique_violation then return false;
 end;
 delete from public.phone_challenges where user_id=p_user;
 return true;
end; $$;
revoke all on function public.begin_phone_challenge(uuid,text,text,boolean),public.finish_phone_challenge(uuid,text) from public,anon,authenticated;
grant execute on function public.begin_phone_challenge(uuid,text,text,boolean),public.finish_phone_challenge(uuid,text) to service_role;

create function public.guard_beta_phone() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
 if tg_table_name='orders' then uid:=new.buyer_id;
 else select user_id into uid from public.sellers where id=new.seller_id; end if;
 if uid is null or not exists(select 1 from public.phone_verifications where user_id=uid and not is_test) then raise exception 'phone verification required'; end if;
 return new;
end; $$;
revoke all on function public.guard_beta_phone() from public,anon,authenticated;
create trigger beta_phone_order before insert on public.orders for each row execute function public.guard_beta_phone();
create trigger beta_phone_listing before insert on public.listings for each row execute function public.guard_beta_phone();
create trigger beta_phone_bank before insert or update on public.seller_bank for each row execute function public.guard_beta_phone();
commit;
