import { Context } from "hono";
import { getCookie } from "hono/cookie";
import { redisConfig } from "@/config/env";
import { RoleEnum } from "generated/prisma";
import { verifySessionToken } from "@/utils/jwt";
import { getClientIp } from "@/utils/client-ip";
import { HTTPException } from "hono/http-exception";
import { getPermissionsForRole } from "@/config/constant/permission.constant";
import { SessionRepository } from "@/modules/sessions/sessions.repository";
import { SessionService } from "@/modules/sessions/sessions.service";
import { authErrorCode, authErrorMessage } from "@/config/constant/auth.constant";

const sessionRepo = SessionRepository;

export async function protect(c: Context, next: () => Promise<void>) {
  const token = getCookie(c, redisConfig.TOKEN_PREFIX_DEFAULT);

  if (!token) {
    throw new HTTPException(401, { message: authErrorMessage.UNAUTHORIZED, cause: authErrorCode.UNAUTHORIZED });
  }

  const payload = await verifySessionToken(token);

  if (!payload) {
    throw new HTTPException(401, { message: authErrorMessage.INVALID_TOKEN, cause: authErrorCode.INVALID_TOKEN });
  }

  const session = await sessionRepo.findSessionWithUser(payload.sid);

  if (!session || session.expiresAt < new Date() || session.user.deletedAt) {
    throw new HTTPException(401, {
      message: authErrorMessage.SESSION_REVOKED,
      cause: authErrorCode.SESSION_REVOKED,
    });
  }

  if (session.user.status === "BANNED") {
    throw new HTTPException(403, {
      message: authErrorMessage.ACCOUNT_BANNED,
      cause: authErrorCode.ACCOUNT_BANNED,
    });
  }

  if (session.user.status === "INACTIVE") {
    throw new HTTPException(403, {
      message: authErrorMessage.EMAIL_NOT_VERIFIED,
      cause: authErrorCode.EMAIL_NOT_VERIFIED,
    });
  }

  // Sliding expiry: using the app before the session runs out starts a new full lifetime.
  // Done before next() so that a handler's cookie changes come after this cookie.
  // The renewal also records the address the session is used from; one that has none yet
  // is renewed right away.
  let expiresAt = session.expiresAt;
  if (SessionService.isDueForRenewal(expiresAt) || (!session.ipAddress && getClientIp(c))) {
    ({ expiredAt: expiresAt } = await SessionService.renew(c, session.id, session.userId));
  }

  const permissions = getPermissionsForRole(session.user.role as RoleEnum);

  c.set("user", {
    id: session.userId,
    ssid: session.id,
    userId: session.userId,
    role: session.user.role,
    status: session.user.status,
    expiresAt,
    permissions,
  });

  await next();
}
