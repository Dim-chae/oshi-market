export function supportEmail(value = process.env.SITE_SUPPORT_EMAIL): string | null {
  const email = value?.trim();
  return email && /^[^\s@<>?&#]+@[^\s@<>?&#]+\.[^\s@<>?&#]+$/.test(email) ? email : null;
}
