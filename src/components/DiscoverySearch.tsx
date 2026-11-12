import { SearchField } from "./SearchField";

export function DiscoverySearch({ query, catalog = false, onSearch }: { query: string; catalog?: boolean; onSearch: (query: string) => void }) {
  return <form key={query} role="search" aria-label={catalog ? "카탈로그 검색" : "매물 검색"} className="mt-4 flex" onSubmit={event => {
    event.preventDefault(); onSearch(new FormData(event.currentTarget).get("q")?.toString().trim() ?? "");
  }}>
    <SearchField defaultValue={query} label={catalog ? "카탈로그 상품 검색" : undefined} placeholder={catalog ? "상품명·상품코드 검색" : undefined} />
  </form>;
}
