export function SearchField({ defaultValue, label = "장르명·캐릭터명·상품명으로 매물 검색", placeholder = "장르명·캐릭터명·상품명 검색" }: { defaultValue?: string; label?: string; placeholder?: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center rounded border border-line bg-bg transition-colors focus-within:border-ink focus-within:bg-card">
      <input type="search" name="q" defaultValue={defaultValue}
        aria-label={label}
        placeholder={placeholder} enterKeyHint="search"
        className="h-11 min-w-0 flex-1 bg-transparent pl-3 text-base outline-none md:text-sm placeholder:text-ink/70" />
      <button type="submit" aria-label="검색" className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded text-ink hover:bg-chip focus-visible:outline-2 focus-visible:outline-offset-2">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true" className="size-5">
          <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" />
        </svg>
      </button>
    </div>
  );
}
