import cuid from "cuid";
import { Context } from "hono";
import { pgsql as db } from "@/lib/database";
import { Prisma, RoleEnum } from "generated/prisma";
import { HTTPException } from "hono/http-exception";
import { getClientIp } from "@/utils/client-ip";
import { generateRandomToken } from "@/utils/generator";
import { userAction } from "@/config/constant/user.constant";
import { hashToken, verifyPassword } from "@/utils/hash";
import { generateSessionToken, setSessionToken } from "@/utils/jwt";
import { loginResponse } from "@/modules/users/user.types";
import { LoginRequest } from "@/modules/auth/auth.schema";
import { UserRepository } from "@/modules/users/user.repository";
import { SessionService } from "@/modules/sessions/sessions.service";
import { SessionRepository } from "@/modules/sessions/sessions.repository";
import { authErrorCode, authErrorMessage } from "@/config/constant/auth.constant";
import { getPermissionsForRole } from "@/config/constant/permission.constant";

export class AuthService {
  static async login(c: Context, request: LoginRequest): Promise<loginResponse> {
    const user = await UserRepository.findByEmail(request.email);

    // Same answer for "no such user", "no password" and "soft deleted" so the response
    // does not reveal which emails are registered.
    if (!user || !user.passwordHash || user.deletedAt) {
      throw new HTTPException(400, { message: authErrorMessage.INVALID_CREDENTIALS, cause: authErrorCode.INVALID_CREDENTIALS });
    }

    if (user.status === "INACTIVE" || !user.verifiedAt) {
      throw new HTTPException(400, { message: authErrorMessage.EMAIL_NOT_VERIFIED, cause: authErrorCode.EMAIL_NOT_VERIFIED });
    }

    if (user.status === "BANNED") {
      throw new HTTPException(403, { message: authErrorMessage.ACCOUNT_BANNED, cause: authErrorCode.ACCOUNT_BANNED });
    }

    const isValid = await verifyPassword({ password: request.password, hash: user.passwordHash });
    if (!isValid) {
      throw new HTTPException(400, { message: authErrorMessage.INVALID_CREDENTIALS, cause: authErrorCode.INVALID_CREDENTIALS });
    }

    return this._createSession(c, user);
  }

  private static async _createSession(c: Context, user: { id: string; name: string; role: string; email: string }): Promise<loginResponse> {
    const randomToken = generateRandomToken();
    const hashedToken = await hashToken(randomToken);
    const agent = c.req.header("user-agent") ?? "unknown";

    const sessionPayload = {
      id: cuid(),
      userId: user.id,
      token: hashedToken,
      userAgent: agent,
      ipAddress: getClientIp(c),
      expiresAt: SessionService.newExpiry(),
    };

    const newSession = await db.$transaction(async (tx: Prisma.TransactionClient) => {
      await UserRepository.updateLastLogin(tx, user.id, new Date());
      const session = await SessionRepository.createSession(tx, sessionPayload);
      await UserRepository.createActivityLog(tx, { userId: user.id, action: userAction.LOGIN, metadata: { userAgent: agent } });
      return session;
    });

    const sessionToken = await generateSessionToken({ sub: user.id, sid: newSession.id });
    setSessionToken(c, sessionToken);

    return {
      token: sessionToken,
      expiredAt: sessionPayload.expiresAt,
      user: { id: user.id, name: user.name, role: user.role, email: user.email },
    };
  }

  static async refreshToken(c: Context, sessionId: string, userId: string): Promise<{ token: string; expiredAt: Date }> {
    return SessionService.renew(c, sessionId, userId);
  }

  static async getMe(c: Context, userId: string) {
    const result = await UserRepository.findById(userId);

    if (!result) {
      throw new HTTPException(404, { message: authErrorMessage.USER_NOT_FOUND, cause: authErrorCode.USER_NOT_FOUND });
    }

    const user = c.get("user");
    const permissions = user?.permissions ?? getPermissionsForRole(result.role as RoleEnum);

    return {
      user: {
        id: result.id,
        email: result.email,
        name: result.name,
        role: result.role,
        status: result.status,
        verifiedAt: result.verifiedAt,
        lastLogin: result.lastLogin,
      },
      permissions,
    };
  }
}
