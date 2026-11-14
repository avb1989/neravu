import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { clientIp } from "./throttle";

/**
 * Sign-in for the person who runs Neravu (/admin). It is separate from owner and caretaker sign-in: its own cookie, only sent to
 * /admin, and a token that says "admin" so an owner's session can never open it.
 *
 * The user name and the password hash can be changed without touching the code: set ADMIN_USER and ADMIN_PASSWORD_HASH (a bcrypt
 * hash) in the environment. The hash below is only the starting one. The password itself is never stored anywhere.
 */
const COOKIE = "neravu_admin";
const MAX_AGE = 60 * 60 * 8; // 8 hours: a working day, then sign in again
const START_USER = "ajinkya";
const START_HASH = "$2b$12$8tCcWdAw/l/7rvhd0nl.T.QlYvxSkfGeMpU/GzPSDVKsBuSUzCcue";

const adminUser = () => (process.env.ADMIN_USER?.trim() || START_USER).toLowerCase();
const adminHash = () => process.env.ADMIN_PASSWORD_HASH?.trim() || START_HASH;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set to a long random string");
    return new TextEncoder().encode("neravu-dev-only-secret-do-not-use");
  }
  return new TextEncoder().encode(s);
}

/** Does this user name and password match? Always does the slow comparison, so the time taken says nothing. */
export async function checkAdminLogin(user: string, password: string): Promise<boolean> {
  const hashOk = await bcrypt.compare(password, adminHash());
  return hashOk && user.trim().toLowerCase() === adminUser();
}

export async function startAdminSession() {
  const token = await new SignJWT({ kind: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(adminUser())
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/admin", maxAge: MAX_AGE });
}

export async function endAdminSession() {
  (await cookies()).set(COOKIE, "", { path: "/admin", maxAge: 0 });
}

/** The signed-in admin's user name, or null. */
export async function currentAdmin(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.kind !== "admin" || !payload.sub || payload.sub !== adminUser()) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

/** For every admin page and action: signed out goes to the admin sign-in. */
export async function requireAdmin(): Promise<string> {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  return a;
}

/** One line in the admin trail. Never throws: a log problem must not stop the work. */
export async function adminLog(action: string, target?: string | null, detail?: string | null) {
  try {
    await db.adminLog.create({ data: { action, target: target ?? null, detail: detail?.slice(0, 500) ?? null, ip: await clientIp() } });
  } catch (e) {
    console.error("admin log failed", e);
  }
}
