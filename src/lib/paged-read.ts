// REST 응답 한도와 무관하게 모든 행을 읽은 뒤 품목 단위로 집계한다.
export async function readAllPages<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, pageSize = 500): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await load(from, from + pageSize - 1);
    if (error || !data) throw new Error(error?.message ?? "조회 실패");
    const page = data;
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
