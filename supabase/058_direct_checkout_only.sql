begin;

create function public.guard_direct_checkout_only()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'test_payment_sessions' then
    raise exception 'new safe payments unavailable';
  end if;
  if new.payment_method is distinct from 'direct' then
    raise exception 'new safe payments unavailable';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_direct_checkout_only() from public, anon, authenticated;

create trigger direct_checkout_only before insert on public.orders
for each row execute function public.guard_direct_checkout_only();
create trigger direct_checkout_only before insert on public.test_payment_sessions
for each row execute function public.guard_direct_checkout_only();

commit;
