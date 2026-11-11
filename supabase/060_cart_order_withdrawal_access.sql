begin;

create policy withdrawal_access on public.cart_order_requests as restrictive to authenticated
using ((select public.withdrawal_access_allowed())) with check ((select public.withdrawal_access_allowed()));
create trigger withdrawal_write_guard before insert or update or delete on public.cart_order_requests
for each row execute function public.guard_withdrawn_write();

commit;
