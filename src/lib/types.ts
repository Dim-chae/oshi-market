// 작품. 치이카와로 시작하고 나중에 늘린다
export type Franchise = {
  id: string;
  name: string;
  aliases?: string[];
};

export type GoodsType =
  | "plush"
  | "mascot"
  | "figure"
  | "acrylic"
  | "badge"
  | "stationery"
  | "living"
  | "bag"
  | "apparel"
  | "etc";

export const GOODS_TYPE_LABEL: Record<GoodsType, string> = {
  plush: "인형",
  mascot: "마스코트",
  figure: "피규어",
  acrylic: "아크릴",
  badge: "캔뱃지",
  stationery: "문구",
  living: "생활용품",
  bag: "가방·파우치",
  apparel: "의류",
  etc: "기타",
};

// 카탈로그 상품. 매물은 상품 단위로 모인다
export type Product = {
  id: string;
  franchiseId: string;
  name: string;
  type: GoodsType;
  series?: string;
  catalogCode?: string;
  originalName?: string;
  variant?: string;
  sourceUrl?: string;
  character?: string;
  // 사용자가 등록한 대표 사진
  photo?: string;
  // 등록 요청 후 운영자 확인 전
  pending?: boolean;
  // 다른 이름(사용자가 요청할 때 쓴 이름 등). 검색에 쓴다
  aliases?: string[];
};

// 처음 받은 포장을 종류별로 부르는 이름
export const PACKAGE_LABEL: Record<GoodsType, string> = {
  plush: "봉투",
  mascot: "봉투",
  figure: "박스",
  acrylic: "포장",
  badge: "포장",
  stationery: "포장",
  living: "포장",
  bag: "택",
  apparel: "택",
  etc: "포장",
};

export type ShipMethod = "normal" | "half";
export const SHIP_METHODS: ShipMethod[] = ["normal", "half"];
export const SHIP_METHOD_LABEL: Record<ShipMethod, string> = {
  normal: "일반택배",
  half: "반값택배",
};

// 반값택배는 같은 편의점끼리만 주고받는다 (GS25 반값택배, CU 알뜰택배, 세븐 착한택배)
export type StoreChain = "gs" | "cu" | "seven";
export const STORE_CHAINS: StoreChain[] = ["gs", "cu", "seven"];
export const STORE_LABEL: Record<StoreChain, string> = {
  gs: "GS25",
  cu: "CU",
  seven: "세븐일레븐",
};

export const shipFeeOf = (
  listing: Pick<Listing, "shipFees">,
  seller: Pick<Seller, "shipFees">,
  method: ShipMethod,
) => listing.shipFees[method] ?? seller.shipFees[method];

export type BodyGrade = "A" | "B" | "C";
export type BoxGrade = "A" | "B" | "C" | "none";

// 카탈로그 상품(productId)에 붙거나, 없으면 제목만 있는 자유 매물
export type Listing = {
  id: string;
  productId?: string;
  title?: string;
  franchiseName: string;
  character?: string;
  goodsType: GoodsType;
  sellerId: string;
  price: number;
  bodyGrade: BodyGrade;
  boxGrade: BoxGrade;
  sealed: boolean;
  memo?: string;
  // 남은 수량 (같은 매물 여러 개)
  quantity: number;
  // reserved: 주문 들어가서 거래 중
  status: "active" | "reserved" | "sold" | "hidden";
  photos: string[];
  shipMethods: ShipMethod[];
  // 매물별 택배비. 없으면 판매자 기본값
  shipFees: Partial<Record<ShipMethod, number>>;
  // 세트(일괄)면 여러 장르·캐릭터 태그
  isSet: boolean;
  setFranchises: string[];
  setCharacters: string[];
  createdAt: string;
};

export type Seller = {
  id: string;
  // 로그인 계정. 예시 판매자는 없음
  userId?: string;
  nickname: string;
  verified?: boolean;
  avatarUrl?: string;
  bio?: string;
  profileGenres?: string[];
  // 방법별 기본 택배비
  shipFees: Record<ShipMethod, number>;
  // 반값택배 보낼 수 있는 편의점
  storeChains: StoreChain[];
  // 이 금액 이상 담으면 배송비 무료
  freeShippingOver?: number;
  // 같은 판매자 거 minCount개 이상이면 rate만큼 할인
  bundleDiscount?: { minCount: number; rate: number };
};

export type ProductSummary = {
  product: Product;
  listingCount: number;
  minPrice: number | null;
  // 매물 사진 중 대표 하나
  photo?: string;
};

export type OrderStatus =
  | "payment_pending"
  | "paid"
  | "accepted"
  | "shipped"
  | "completed"
  | "declined"
  | "cancelled"
  | "expired"
  | "claimed"
  | "returned";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  payment_pending: "테스트 결제 대기",
  paid: "판매자 수락 대기",
  accepted: "발송 준비 중",
  shipped: "배송 중",
  completed: "구매확정",
  declined: "판매자가 취소 (환불)",
  cancelled: "구매자가 취소 (환불)",
  expired: "수락 기한 지나 취소 (환불)",
  claimed: "클레임 처리 중",
  returned: "반품 완료 (환불)",
};

export type Order = {
  id: string;
  pg_refund_pending?: boolean;
  pg_refunded?: number;
  test_payment_session_id?: string | null;
  buyer_id: string;
  seller_id: string;
  status: OrderStatus;
  payment_method: "safe" | "direct";
  direct_payment_status: "awaiting_payment" | "payment_reported" | "confirmed" | "legacy_unverified" | null;
  depositor_reason_detail?: string | null;
  depositor_reason?: "family" | "proxy" | "name_format" | "other" | null;
  depositor_name?: string | null;
  direct_payment_due_at: string | null;
  direct_payment_reported_at: string | null;
  direct_payment_confirmed_at: string | null;
  ship_method: ShipMethod;
  items_total: number;
  discount: number;
  shipping_fee: number;
  buyer_fee: number;
  total: number;
  recipient_name: string;
  recipient_phone: string;
  recipient_address: string;
  pickup_chain: StoreChain | null;
  pickup_store: string | null;
  // 판매자가 일반택배로 바꿔달라고 요청한 차액
  ship_change_fee: number | null;
  tracking_company: string | null;
  tracking_number: string | null;
  created_at: string;
  accept_by: string;
  order_items: { listing_id: string; title: string; price: number }[];
  sellers: { nickname: string; user_id: string | null; seller_verifications?: { seller_id: string } | null };
};
