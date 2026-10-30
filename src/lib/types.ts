// 작품. 치이카와로 시작하고 나중에 늘린다
export type Franchise = {
  id: string;
  name: string;
};

export type GoodsType = "plush" | "mascot" | "figure" | "acrylic" | "badge" | "etc";

export const GOODS_TYPE_LABEL: Record<GoodsType, string> = {
  plush: "인형",
  mascot: "마스코트",
  figure: "피규어",
  acrylic: "아크릴",
  badge: "캔뱃지",
  etc: "기타",
};

// 카탈로그 상품. 매물은 상품 단위로 모인다
export type Product = {
  id: string;
  franchiseId: string;
  name: string;
  type: GoodsType;
  series?: string;
};

export type BodyGrade = "A" | "B" | "C";
export type BoxGrade = "A" | "B" | "C" | "none";

export type Listing = {
  id: string;
  productId: string;
  sellerId: string;
  price: number;
  bodyGrade: BodyGrade;
  boxGrade: BoxGrade;
  sealed: boolean;
  memo?: string;
  // MVP는 결제 없이 오픈채팅으로 거래
  openChatUrl: string;
  status: "active" | "sold" | "hidden";
  createdAt: string;
};

export type Seller = {
  id: string;
  nickname: string;
};

export type ProductSummary = {
  product: Product;
  listingCount: number;
  minPrice: number | null;
};
