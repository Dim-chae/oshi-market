"use client";

import { useEffect, useId, useRef, useState } from "react";
import { addressError } from "@/lib/shipping-validation";
import { loadPostcode } from "@/lib/postcode";

export function ShippingAddress({ onChange, showError = false }: {
  onChange: (address: string) => void;
  showError?: boolean;
}) {
  const id = useId();
  const [base, setBase] = useState("");
  const [detail, setDetail] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const detailInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const attempt = useRef(0);
  useEffect(() => () => { attempt.current++; }, []);
  const full = (b: string, d: string) => [b, d.trim()].filter(Boolean).join(" ");
  const invalid = showError ? (!base ? "주소 검색 후 기본 주소 선택" : addressError(full(base, detail))) : "";

  async function search() {
    const current = ++attempt.current;
    setBusy(true);
    setError("");
    setOpen(true);
    try {
      const Postcode = await loadPostcode();
      if (current !== attempt.current || !container.current) return;
      new Postcode({ width: "100%", height: 400, oncomplete: (result) => {
        if (current !== attempt.current) return;
        setBase(result.address);
        setDetail("");
        onChange(result.address);
        setOpen(false);
        requestAnimationFrame(() => {
          if (current === attempt.current) detailInput.current?.focus();
        });
      } }).embed(container.current);
    } catch {
      if (current === attempt.current) {
        setError("주소 검색 연결 실패 · 다시 검색");
        setOpen(false);
      }
    } finally {
      if (current === attempt.current) setBusy(false);
    }
  }

  return <div className="flex flex-col gap-2">
    <label htmlFor={`${id}-base`} className="text-sm">기본 주소</label>
    <div className="flex gap-2">
      <input id={`${id}-base`} value={base} readOnly placeholder="주소 검색"
        aria-invalid={!!invalid} aria-describedby={invalid ? `${id}-error` : undefined}
        className="h-11 min-w-0 flex-1 rounded border border-line px-3 text-base" />
      <button ref={searchButton} type="button" onClick={search} disabled={busy}
        aria-expanded={open} aria-controls={`${id}-search`}
        className="h-11 shrink-0 rounded border border-line px-3 text-sm disabled:opacity-40">
        {busy ? "연결 중" : "주소 검색"}
      </button>
    </div>
    <div id={`${id}-search`} hidden={!open}>
      <button type="button" className="mb-2 min-h-11 text-sm underline" onClick={() => {
        attempt.current++;
        setOpen(false);
        setBusy(false);
        searchButton.current?.focus();
      }}>주소 검색 닫기</button>
      <div ref={container} className="h-[400px] w-full" />
    </div>
    <label htmlFor={`${id}-detail`} className="text-sm">상세 주소 (선택)</label>
    <input id={`${id}-detail`} ref={detailInput} value={detail} disabled={!base}
      aria-invalid={!!invalid} aria-describedby={invalid ? `${id}-error` : undefined}
      autoComplete="address-line2" maxLength={200} placeholder="동·호수 등"
      onChange={(e) => { setDetail(e.target.value); onChange(full(base, e.target.value)); }}
      className="h-11 rounded border border-line px-3 text-base disabled:opacity-40" />
    {(error || invalid) && <p id={`${id}-error`} role="alert" className="text-xs text-point">{error || invalid}</p>}
  </div>;
}
