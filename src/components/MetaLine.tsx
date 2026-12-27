import type { ReactNode } from "react";

// 분류·통계처럼 짧은 값 여러 개를 구분 기호 없이 간격으로 나눠 한 줄에 표시한다.
export function MetaLine({ items, className = "", ...rest }: { items: ReactNode[]; className?: string } & Record<`data-${string}`, string | boolean>) {
  const shown = items.filter(item => item !== null && item !== undefined && item !== false && item !== "");
  return <span {...rest} className={`flex flex-wrap gap-x-2 ${className}`}>
    {shown.map((item, index) => <span key={index} className="min-w-0 break-words">{item}</span>)}
  </span>;
}
