import { Context } from "hono";
import { sign } from "hono/jwt";
import { verify } from "hono/jwt";
import { deleteCookie, setCookie } from "hono/cookie";
import { redisConfig, databaseConfig } from "@/config/env";

// types/jwt.ts
export type SessionTokenPayload = {
  sub: string;
  sid: string;
  exp: number;
};

export const generateTTL = (seconds: number) => {
  return Math.floor(Date.now() / 1000) + seconds;
};

export async function generateSessionToken(data: Object): Promise<string> {
  const payload = {
    ...data,
    exp: Math.floor(Date.now() / 1000) + redisConfig.SESSION_EXP_IN,
  };

  return sign(payload, databaseConfig.SESSION_SECRET, "HS256");
}

export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const payload = (await verify(token, databaseConfig.SESSION_SECRET, "HS256")) as SessionTokenPayload;
    return payload;
  } catch (err) {
    return null;
  }
}

function sessionCookieOptions() {
  return {
    path: "/",
    httpOnly: true,
    secure: databaseConfig.MODE === "production",
    sameSite: "Lax" as const,
  };
}

// maxAge keeps the cookie across browser restarts, for as long as the session itself lives.
export function setSessionToken(c: Context, token: string) {
  setCookie(c, redisConfig.TOKEN_PREFIX_DEFAULT, token, { ...sessionCookieOptions(), maxAge: redisConfig.SESSION_EXP_IN });
}

export function clearSessionToken(c: Context) {
  deleteCookie(c, redisConfig.TOKEN_PREFIX_DEFAULT, sessionCookieOptions());
}
