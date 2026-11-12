"use client";

import type { DiscoveryFilters as Filters } from "@/lib/discovery";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";

const selectStyle = "h-11 w-full min-w-0 rounded border border-line bg-card px-3 text-sm focus-visible:outline-2";

export function DiscoveryFilters({ filters, genres, characters, onChange }: {
  filters: Filters; genres: string[]; characters: string[]; onChange: (patch: Partial<Filters>) => void;
}) {
  const options = filters.f && !genres.includes(filters.f) ? [filters.f, ...genres] : genres;
  return <div data-discovery-filters className="mt-3 grid grid-cols-2 gap-2 border-b border-line pb-4 sm:flex">
    <div className="min-w-0 sm:w-48">
      <label className="sr-only" htmlFor="discovery-genre">장르</label>
      <select id="discovery-genre" value={filters.f} onChange={event => onChange({ f: event.target.value })} className={selectStyle}>
        <option value="">전체 장르</option>{options.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </div>
    {filters.f && <div className="min-w-0 sm:w-48">
      <label className="sr-only" htmlFor="discovery-character">캐릭터</label>
      <select id="discovery-character" value={filters.c} onChange={event => onChange({ c: event.target.value })} className={selectStyle}>
        <option value="">전체 캐릭터</option>{characters.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </div>}
    <div className="min-w-0 sm:w-40">
      <label className="sr-only" htmlFor="discovery-type">굿즈 종류</label>
      <select id="discovery-type" value={filters.type} onChange={event => onChange({ type: event.target.value as GoodsType | "" })} className={selectStyle}>
        <option value="">전체 카테고리</option>{Object.entries(GOODS_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
  </div>;
}
