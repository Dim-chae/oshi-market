-- 운영자 중재: disputed 클레임에만 반품 진행 또는 기각. 결제·환불 실행은 기존 테스트 흐름 유지.
begin;

create table public.claim_decisions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.claims (order_id),
  admin_id uuid not null references auth.users (id),
  action text not null check (action in ('return', 'dismiss')),
  note text not null check (length(trim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.claim_decisions enable row level security;
create policy "admin reads decisions" on public.claim_decisions for select to authenticated
  using ((select public.is_admin()));
revoke all on public.claim_decisions from public, anon, authenticated;
grant select on public.claim_decisions to authenticated;

-- 주문의 주소·전화번호를 운영자에게 일괄 공개하지 않고 필요한 클레임만 반환한다.
create function public.admin_claims() returns table (
  order_id uuid, reason text, detail text, photos text[], status text,
  created_at timestamptz, refund_amount integer, return_tracking text,
  order_total integer, item_title text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
    select c.order_id, c.reason, c.detail, c.photos, c.status, c.created_at,
      c.refund_amount, c.return_tracking, o.total,
      (select string_agg(i.title, ', ' order by i.title) from public.order_items i where i.order_id = o.id)
    from public.claims c join public.orders o on o.id = c.order_id
    where c.status = 'disputed' and o.status = 'claimed'
    order by c.created_at, c.order_id;
end;
$$;

create function public.resolve_claim(p_order_id uuid, p_action text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_action is null or p_action not in ('return', 'dismiss') then raise exception 'bad action'; end if;
  if p_note is null or length(trim(p_note)) not between 1 and 2000 then raise exception 'note required'; end if;
  -- 주문 → 클레임 순서로 잠가 중복 중재와 상태 경합을 막는다.
  perform 1 from public.orders where id = p_order_id and status = 'claimed' for update;
  if not found then raise exception 'cannot resolve'; end if;
  perform 1 from public.claims where order_id = p_order_id and status = 'disputed' for update;
  if not found then raise exception 'not disputed'; end if;

  if p_action = 'return' then
    update public.claims set status = 'return_requested', refund_amount = null, resolved_at = null
      where order_id = p_order_id;
  else
    update public.claims set status = 'resolved', refund_amount = null, resolved_at = now()
      where order_id = p_order_id;
    update public.orders set status = 'shipped' where id = p_order_id;
  end if;
  insert into public.claim_decisions (order_id, admin_id, action, note)
    values (p_order_id, auth.uid(), p_action, trim(p_note));
  perform public.claim_note(p_order_id, true,
    case when p_action = 'return' then '운영자 중재: 반품 진행' else '운영자 중재: 클레임 기각' end);
  perform public.claim_note(p_order_id, false,
    case when p_action = 'return' then '운영자 중재: 반품 진행' else '운영자 중재: 클레임 기각' end);
end;
$$;
revoke all on function public.admin_claims() from public, anon;
revoke all on function public.resolve_claim(uuid, text, text) from public, anon;
grant execute on function public.admin_claims() to authenticated;
grant execute on function public.resolve_claim(uuid, text, text) to authenticated;

commit;
