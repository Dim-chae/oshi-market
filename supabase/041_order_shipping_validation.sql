-- 기존 주문 이력은 보존하고 신규 주문·배송정보 변경에만 적용한다.
create function public.validate_order_shipping() returns trigger
language plpgsql set search_path = '' as $$
declare
  phone text;
begin
  if TG_OP = 'UPDATE' then
    if (new.recipient_name, new.recipient_phone, new.recipient_address, new.ship_method, new.pickup_chain, new.pickup_store)
      is not distinct from
      (old.recipient_name, old.recipient_phone, old.recipient_address, old.ship_method, old.pickup_chain, old.pickup_store) then
      return new;
    end if;
  end if;
  new.recipient_name := btrim(new.recipient_name);
  new.recipient_phone := btrim(new.recipient_phone);
  new.recipient_address := btrim(new.recipient_address);
  new.pickup_store := btrim(new.pickup_store);
  if new.recipient_name is null or char_length(new.recipient_name) not between 1 and 50
    or new.recipient_name ~ '[[:cntrl:]]' or new.recipient_name !~ '[[:alpha:]]' then
    raise exception 'invalid recipient name' using errcode = '22023';
  end if;
  phone := translate(new.recipient_phone, ' -', '');
  if new.recipient_phone is null or char_length(new.recipient_phone) > 20 or new.recipient_phone !~ '^[0-9 -]+$'
    or phone !~ '^(010[0-9]{8}|01[16789][0-9]{7,8}|02[0-9]{7,8}|0([3-6][1-5]|70)[0-9]{7,8}|050[0-9]{8,9})$' then
    raise exception 'invalid recipient phone' using errcode = '22023';
  end if;
  new.recipient_phone := phone;
  if new.ship_method = 'normal' then
    if new.recipient_address is null or char_length(new.recipient_address) not between 8 and 200
      or new.recipient_address ~ '[[:cntrl:]]' or new.recipient_address !~ '[가-힣A-Za-z]'
      or new.recipient_address !~ '[0-9]' then
      raise exception 'invalid recipient address' using errcode = '22023';
    end if;
    new.pickup_chain := null;
    new.pickup_store := null;
  elsif new.ship_method = 'half' then
    if new.pickup_chain is null or new.pickup_chain not in ('gs','cu','seven')
      or new.pickup_store is null or char_length(new.pickup_store) not between 2 and 100
      or new.pickup_store ~ '[[:cntrl:]]' or new.pickup_store !~ '[[:alpha:]]' then
      raise exception 'invalid pickup' using errcode = '22023';
    end if;
    new.recipient_address := '';
  else
    raise exception 'invalid shipping method' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function public.validate_order_shipping() from public, anon, authenticated;
create trigger validate_order_shipping before insert or update on public.orders
for each row execute function public.validate_order_shipping();
