import { Prisma } from "generated/prisma";
import { pgsql as database } from "@/lib/database";
import { createSessionData } from "@/modules/sessions/sessions.types";

export class SessionRepository {
  static async findSessionWithUser(sessionId: string) {
    return await database.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        userAgent: true,
        ipAddress: true,
        expiresAt: true,
        createdAt: true,
        user: {
          select: {
            email: true,
            name: true,
            role: true,
            status: true,
            deletedAt: true,
          },
        },
      },
    });
  }

  static async createSession(tx: Prisma.TransactionClient | null, sessions: createSessionData): Promise<{ id: string }> {
    const db = tx ?? database;
    const session = await db.session.create({
      data: {
        id: sessions.id,
        userId: sessions.userId,
        token: sessions.token,
        userAgent: sessions.userAgent,
        ipAddress: sessions.ipAddress,
        expiresAt: sessions.expiresAt,
      },
    });

    return { id: session.id };
  }

  // updateMany: a session revoked while this request was running must not turn into an error.
  // A null ipAddress (not determinable for this request) keeps the stored one.
  static async updateExpiry(sessionId: string, expiresAt: Date, ipAddress: string | null): Promise<void> {
    await database.session.updateMany({
      where: { id: sessionId },
      data: { expiresAt, ipAddress: ipAddress ?? undefined },
    });
  }
}
