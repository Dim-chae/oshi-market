export type PhotoContribution = {
  allowed: boolean | null;
  first_listing_id: string | null;
  policy_version: number;
};

export function readPhotoContribution(value: unknown): PhotoContribution {
  if (!value || typeof value !== "object") throw Error("Invalid photo contribution response");
  const row = value as Record<string, unknown>;
  if ((row.allowed !== null && typeof row.allowed !== "boolean") ||
      (row.first_listing_id !== null && typeof row.first_listing_id !== "string") || row.policy_version !== 1) {
    throw Error("Invalid photo contribution response");
  }
  return {allowed: row.allowed, first_listing_id: row.first_listing_id, policy_version: 1};
}
