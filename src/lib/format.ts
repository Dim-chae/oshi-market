export function won(price: number) {
  return `${price.toLocaleString("ko-KR")}원`;
}

// 카탈로그 상품명, 없으면 판매자가 쓴 제목
export const listingName = (
  listing: { title?: string },
  product?: { name: string },
) => product?.name ?? listing.title ?? "";

// 번개장터식 등록 경과: 방금 전, N분 전, N시간 전, N일 전, N주 전, N달 전, N년 전
export function timeAgo(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  if (days < 30) return `${Math.floor(days / 7)}주 전`;
  if (days < 365) return `${Math.floor(days / 30)}달 전`;
  return `${Math.floor(days / 365)}년 전`;
}
