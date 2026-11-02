export type LoginMethods = { google: boolean; kakao: boolean; email: boolean };

export function parseLoginMethods(value: unknown): LoginMethods {
  if (!value || typeof value !== "object" || !("external" in value)) throw new Error("Invalid login configuration");
  const external = value.external;
  if (!external || typeof external !== "object") throw new Error("Invalid login configuration");
  const methods = {} as LoginMethods;
  for (const name of ["google", "kakao", "email"] as const) {
    if (!(name in external) || typeof (external as Record<string,unknown>)[name] !== "boolean") throw new Error("Invalid login configuration");
    methods[name] = (external as Record<string,boolean>)[name];
  }
  return methods;
}

export async function loadLoginMethods(url: string, key: string, signal: AbortSignal, request: typeof fetch = fetch): Promise<LoginMethods> {
  const response = await request(`${url}/auth/v1/settings`, {
    headers: { apikey: key }, signal, cache: "no-store", credentials: "omit", redirect: "error",
  });
  if (!response.ok) throw new Error("Login configuration unavailable");
  return parseLoginMethods(await response.json());
}
