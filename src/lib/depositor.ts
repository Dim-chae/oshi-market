export const DEPOSITOR_REASONS = {
  family: '가족 명의로 입금',
  proxy: '지인이 대신 입금',
  name_format: '이름 표기 차이',
  other: '기타',
} as const;
export type DepositorReason = keyof typeof DEPOSITOR_REASONS;
