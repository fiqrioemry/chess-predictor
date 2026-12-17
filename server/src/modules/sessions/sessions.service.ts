import { Context } from "hono";
import { redisConfig } from "@/config/env";
import { getClientIp } from "@/utils/client-ip";
import { authLimit } from "@/config/constant/auth.constant";
import { generateSessionToken, setSessionToken } from "@/utils/jwt";
import { SessionRepository } from "@/modules/sessions/sessions.repository";

export class SessionService {
  // The DB row, the JWT and the cookie all live for SESSION_EXPIRES_IN (7 days).
  static newExpiry(): Date {
    return new Date(Date.now() + redisConfig.SESSION_EXP_IN * 1000);
  }

  // True once a session has been running down for more than SESSION_RENEW_INTERVAL, so that
  // a page firing many requests does not write to the database on every one of them.
  static isDueForRenewal(expiresAt: Date): boolean {
    const remainingMs = expiresAt.getTime() - Date.now();
    return remainingMs < (redisConfig.SESSION_EXP_IN - authLimit.SESSION_RENEW_INTERVAL) * 1000;
  }

  /** Restarts the full session lifetime: new DB expiry, new JWT, new cookie. */
  static async renew(c: Context, sessionId: string, userId: string): Promise<{ token: string; expiredAt: Date }> {
    const expiredAt = this.newExpiry();
    await SessionRepository.updateExpiry(sessionId, expiredAt, getClientIp(c));

    const token = await generateSessionToken({ sub: userId, sid: sessionId });
    setSessionToken(c, token);

    return { token, expiredAt };
  }
}
