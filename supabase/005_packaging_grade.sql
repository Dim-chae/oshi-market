-- 박스 등급 → 포장 등급(박스·봉투). 봉투째 미개봉인 누이·마스코트는 포장 A
update listings set box_grade = 'A' where box_grade = 'none' and sealed and product_id in ('c1', 'c2', 'c3');
