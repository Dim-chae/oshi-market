export const SHIPPING_ERRORS = {
  name: "받는 사람 이름 1~50자 · 문자 포함 필수",
  phone: "연락처 형식 확인 · 국내 전화번호 입력",
  address: "주소 확인 · 기본 주소와 건물번호 필수, 8~200자",
  pickup: "받을 점포명 2~100자 · 문자 포함 필수",
};

const controls = /[\u0000-\u001f\u007f-\u009f]/;
const size = (value: string) => Array.from(value.trim()).length;
export const normalizePhone = (value: string) => value.replace(/[ -]/g, "");

export function nameError(value: string) {
  return size(value) < 1 || size(value) > 50 || controls.test(value) || !/\p{L}/u.test(value)
    ? SHIPPING_ERRORS.name : "";
}

export function phoneError(value: string) {
  const phone = normalizePhone(value.trim());
  return size(value) > 20 || !/^[0-9 -]+$/.test(value.trim()) ||
    !/^(?:010[0-9]{8}|01[16789][0-9]{7,8}|02[0-9]{7,8}|0(?:[3-6][1-5]|70)[0-9]{7,8}|050[0-9]{8,9})$/.test(phone)
    ? SHIPPING_ERRORS.phone : "";
}

export function addressError(value: string) {
  return size(value) < 8 || size(value) > 200 || controls.test(value) ||
    !/[가-힣A-Za-z]/.test(value) || !/[0-9]/.test(value)
    ? SHIPPING_ERRORS.address : "";
}

export function pickupError(value: string) {
  return size(value) < 2 || size(value) > 100 || controls.test(value) || !/\p{L}/u.test(value)
    ? SHIPPING_ERRORS.pickup : "";
}

export function shippingRpcError(message: string) {
  if (message.includes("invalid recipient name")) return SHIPPING_ERRORS.name;
  if (message.includes("invalid recipient phone")) return SHIPPING_ERRORS.phone;
  if (message.includes("invalid recipient address")) return SHIPPING_ERRORS.address;
  if (message.includes("invalid pickup")) return SHIPPING_ERRORS.pickup;
  return "";
}
