"use client";

import { useRef, useState } from "react";
import { Thumb } from "./Thumb";
import type { GoodsType } from "@/lib/types";

export function ListingPhotos({ photos, type }: { photos: string[]; type?: GoodsType }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  function move(offset: number) {
    const element = track.current;
    if (!element) return;
    const next = Math.max(0, Math.min(photos.length - 1, index + offset));
    element.scrollTo({ left: next * element.clientWidth, behavior: "instant" });
    setIndex(next);
  }

  if (photos.length === 0) {
    return <Thumb type={type} className="aspect-square w-full" />;
  }

  return (
    <section aria-label="매물 사진" className="relative min-w-0">
      <div
        ref={track}
        tabIndex={photos.length > 1 ? 0 : undefined}
        aria-label="사진 넘기기"
        onScroll={(event) => {
          const element = event.currentTarget;
          if (element.clientWidth) {
            setIndex(Math.max(0, Math.min(photos.length - 1, Math.round(element.scrollLeft / element.clientWidth))));
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
        className="flex aspect-square snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        {photos.map((src, i) => (
          <Thumb key={`${src}-${i}`} src={src} alt={`매물 사진 ${i + 1}`} className="aspect-square w-full shrink-0 snap-center" />
        ))}
      </div>
      {photos.length > 1 && (
        <>
          {([-1, 1] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              aria-label={direction === -1 ? "이전 사진" : "다음 사진"}
              disabled={direction === -1 ? index === 0 : index === photos.length - 1}
              onClick={() => move(direction)}
              className={`absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded bg-accent/75 text-white hover:bg-accent disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${direction === -1 ? "left-3" : "right-3"}`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                <path d={direction === -1 ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
              </svg>
            </button>
          ))}
          <span role="status" aria-live="polite" aria-atomic="true" aria-label={`사진 ${index + 1} / ${photos.length}`} className="pointer-events-none absolute bottom-3 right-3 rounded bg-accent/75 px-2.5 py-1 text-xs tabular-nums text-white">
            {index + 1} / {photos.length}
          </span>
        </>
      )}
    </section>
  );
}
