import type { Franchise, Listing, Product, Seller } from "./types";

// DB 붙이기 전까지 쓰는 샘플 데이터
export const franchises: Franchise[] = [{ id: "chiikawa", name: "치이카와" }];

export const products: Product[] = [
  { id: "p1", franchiseId: "chiikawa", name: "치이카와 누이 S", type: "plush", series: "누이" },
  { id: "p2", franchiseId: "chiikawa", name: "하치와레 누이 S", type: "plush", series: "누이" },
  { id: "p3", franchiseId: "chiikawa", name: "우사기 누이 S", type: "plush", series: "누이" },
  { id: "p4", franchiseId: "chiikawa", name: "치이카와 마스코트 키링", type: "mascot", series: "마스코트" },
  { id: "p5", franchiseId: "chiikawa", name: "우사기 마스코트 키링", type: "mascot", series: "마스코트" },
  { id: "p6", franchiseId: "chiikawa", name: "모몽가 마스코트 키링", type: "mascot", series: "마스코트" },
  { id: "p7", franchiseId: "chiikawa", name: "하치와레 아크릴 스탠드", type: "acrylic" },
  { id: "p8", franchiseId: "chiikawa", name: "쿠리만쥬 캔뱃지", type: "badge" },
];

export const sellers: Seller[] = [
  { id: "s1", nickname: "피규어상자" },
  { id: "s2", nickname: "모몽가" },
  { id: "s3", nickname: "우사기" },
];

const openChat = "https://open.kakao.com/";

export const listings: Listing[] = [
  { id: "l1", productId: "p1", sellerId: "s1", price: 19000, bodyGrade: "A", boxGrade: "none", sealed: true, memo: "택 그대로 있어요", openChatUrl: openChat, status: "active", createdAt: "2026-10-30" },
  { id: "l2", productId: "p1", sellerId: "s2", price: 15000, bodyGrade: "B", boxGrade: "none", sealed: false, memo: "전시만 했어요. 먼지 털어서 보내요", openChatUrl: openChat, status: "active", createdAt: "2026-10-29" },
  { id: "l3", productId: "p1", sellerId: "s3", price: 17000, bodyGrade: "A", boxGrade: "none", sealed: false, openChatUrl: openChat, status: "active", createdAt: "2026-10-28" },
  { id: "l4", productId: "p3", sellerId: "s1", price: 21000, bodyGrade: "A", boxGrade: "none", sealed: true, openChatUrl: openChat, status: "active", createdAt: "2026-10-30" },
  { id: "l5", productId: "p5", sellerId: "s3", price: 9000, bodyGrade: "A", boxGrade: "A", sealed: true, openChatUrl: openChat, status: "active", createdAt: "2026-10-31" },
  { id: "l6", productId: "p5", sellerId: "s2", price: 8000, bodyGrade: "B", boxGrade: "B", sealed: false, memo: "포장 비닐 살짝 구겨짐", openChatUrl: openChat, status: "active", createdAt: "2026-10-27" },
  { id: "l7", productId: "p6", sellerId: "s1", price: 11000, bodyGrade: "A", boxGrade: "A", sealed: true, openChatUrl: openChat, status: "active", createdAt: "2026-10-26" },
  { id: "l8", productId: "p7", sellerId: "s2", price: 7000, bodyGrade: "A", boxGrade: "C", sealed: false, memo: "박스 모서리 눌림", openChatUrl: openChat, status: "active", createdAt: "2026-10-25" },
];
