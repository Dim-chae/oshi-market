let pending = false;

export function capturePasswordRecovery(): void {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery") pending = true;
}

export function passwordRecoveryPending(): boolean {
  return pending;
}

export function setPasswordRecoveryPending(value: boolean): void {
  pending = value;
}
