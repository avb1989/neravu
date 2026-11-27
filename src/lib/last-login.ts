import { cookies } from "next/headers";

/**
 * "Who signed in last on this phone": the mobile number and the name, kept in a cookie on that phone only, so the next visit to the sign-in page
 * opens with both already filled in. Never the password. The server never tells anyone the name that goes with a number it was not given: this
 * only comes back to the browser that stored it.
 */
export const LAST_LOGIN_COOKIE = "nv_last";

export type LastLogin = { phone: string; name: string };

export async function rememberLogin(phoneKey: string, name: string): Promise<void> {
  (await cookies()).set(LAST_LOGIN_COOKIE, JSON.stringify({ p: phoneKey, n: name.slice(0, 80) }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function lastLogin(): Promise<LastLogin | null> {
  const raw = (await cookies()).get(LAST_LOGIN_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { p?: unknown; n?: unknown };
    if (typeof v.p !== "string" || !/^\d{10}$/.test(v.p) || typeof v.n !== "string") return null;
    return { phone: v.p, name: v.n };
  } catch {
    return null;
  }
}
