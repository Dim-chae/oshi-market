-- 받을 편의점은 주문할 때마다 고른다 (기본값은 브라우저에 지난번 것). MY 설정은 없앤다
alter table sellers drop column preferred_store;
