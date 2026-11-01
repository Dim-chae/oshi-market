export function won(price: number) {
  return `${price.toLocaleString("ko-KR")}원`;
}

// 카탈로그 상품명, 없으면 판매자가 쓴 제목
export const listingName = (
  listing: { title?: string },
  product?: { name: string },
) => product?.name ?? listing.title ?? "";
