import "server-only";
import { count } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  SessionPayload,
  signSessionToken,
  verifySessionToken,
} from "./session-token";

export async function hasAnyAdminUser(): Promise<boolean> {
  const [row] = await db.select({ total: count() }).from(adminUsers);
  return (row?.total ?? 0) > 0;
}

export async function getAdminSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireAdminSession(): Promise<SessionPayload> {
  const session = await getAdminSession();
  if (!session) {
    const initialized = await hasAnyAdminUser();
    redirect(initialized ? "/login" : "/setup");
  }
  return session;
}

export async function setAdminSessionCookie(user: {
  id: number;
  username: string;
  displayName: string;
}): Promise<void> {
  const token = await signSessionToken({
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
