-- 실제 인증 제공자의 서버 검증 결과 전용. 로그인·계좌 입력으로 인증을 발급하지 않는다.
begin;

create table public.identity_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  provider text not null check (length(btrim(provider))>0),
  reference text not null check (length(btrim(reference))>0),
  verified_at timestamptz not null,
  revoked_at timestamptz,
  unique(provider,reference)
);
create table public.bank_verifications (
  seller_id uuid primary key references public.sellers(id) on delete cascade,
  identity_id uuid not null references public.identity_verifications(id) on delete cascade,
  identity_verified_at timestamptz not null,
  bank_token uuid not null,
  provider text not null check (length(btrim(provider))>0),
  reference text not null check (length(btrim(reference))>0),
  verified_at timestamptz not null,
  revoked_at timestamptz,
  unique(provider,reference)
);
alter table public.identity_verifications enable row level security;
alter table public.bank_verifications enable row level security;
revoke all on public.identity_verifications,public.bank_verifications from public,anon,authenticated;
grant all on public.identity_verifications,public.bank_verifications to service_role;

alter table public.seller_bank add column verification_token uuid not null default gen_random_uuid();
create function public.rotate_bank_verification_token() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then new.verification_token:=gen_random_uuid();
  elsif (new.bank,new.account,new.holder) is distinct from (old.bank,old.account,old.holder)
    then new.verification_token:=gen_random_uuid();
  else new.verification_token:=old.verification_token;
  end if;
  return new;
end;
$$;
revoke all on function public.rotate_bank_verification_token() from public,anon,authenticated;
create trigger rotate_bank_verification_token before insert or update on public.seller_bank
for each row execute function public.rotate_bank_verification_token();

create function public.identity_is_verified(p_user_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.identity_verifications where user_id=p_user_id and revoked_at is null);
$$;
create function public.seller_has_trade_verification(p_seller_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.sellers s
    join public.identity_verifications i on i.user_id=s.user_id and i.revoked_at is null
    join public.seller_bank b on b.seller_id=s.id
    join public.bank_verifications v on v.seller_id=s.id and v.identity_id=i.id
      and v.identity_verified_at=i.verified_at and v.bank_token=b.verification_token and v.revoked_at is null
    where s.id=p_seller_id);
$$;
revoke all on function public.identity_is_verified(uuid),public.seller_has_trade_verification(uuid) from public,anon,authenticated;

create function public.my_trade_eligibility() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('identity_verified',public.identity_is_verified(auth.uid()),
    'bank_verified',public.seller_has_trade_verification(public.my_seller_id()));
$$;
create function public.can_publish_listing(p_seller_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(p_seller_id=public.my_seller_id() and public.seller_has_trade_verification(p_seller_id),false);
$$;
revoke all on function public.my_trade_eligibility(),public.can_publish_listing(uuid) from public,anon;
grant execute on function public.my_trade_eligibility(),public.can_publish_listing(uuid) to authenticated;

-- 기존 소유자 정책과 AND로 적용. 내부 재고 복구 함수는 기존처럼 RLS를 우회한다.
create policy "verified listing insert" on public.listings as restrictive for insert to authenticated
  with check (status<>'active' or public.can_publish_listing(seller_id));
create policy "verified listing publish" on public.listings as restrictive for update to authenticated
  with check (status<>'active' or public.can_publish_listing(seller_id));

create function public.require_order_verification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- 인증 철회·계좌 변경과 주문 접수를 직렬화한다.
  perform 1 from public.identity_verifications where user_id=new.buyer_id
    or user_id=(select user_id from public.sellers where id=new.seller_id) order by user_id for share;
  perform 1 from public.seller_bank where seller_id=new.seller_id for share;
  perform 1 from public.bank_verifications where seller_id=new.seller_id for share;
  if not public.identity_is_verified(new.buyer_id) then raise exception 'buyer identity verification required'; end if;
  if not public.seller_has_trade_verification(new.seller_id) then raise exception 'seller trade verification required'; end if;
  return new;
end;
$$;
revoke all on function public.require_order_verification() from public,anon,authenticated;
create trigger require_order_verification before insert on public.orders
for each row execute function public.require_order_verification();
commit;
