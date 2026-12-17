import { Prisma } from "generated/prisma";
import { pgsql as database } from "@/lib/database";
import { createUserActivityLogData } from "@/modules/users/user.types";

export class UserRepository {
  static async findByEmail(email: string) {
    return await database.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        passwordHash: true,
        status: true,
        verifiedAt: true,
        deletedAt: true,
      },
    });
  }

  static async findById(id: string) {
    return await database.user.findUnique({
      where: { id, deletedAt: null },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        verifiedAt: true,
        lastLogin: true,
        createdAt: true,
      },
    });
  }

  static async updateLastLogin(tx: Prisma.TransactionClient | null, userId: string, lastLogin: Date): Promise<void> {
    const db = tx ?? database;
    await db.user.update({
      where: { id: userId },
      data: { lastLogin },
    });
  }

  static async createActivityLog(tx: Prisma.TransactionClient | null, request: createUserActivityLogData): Promise<void> {
    const db = tx ?? database;
    await db.userActivityLog.create({
      data: {
        userId: request.userId,
        action: request.action,
        metadata: request.metadata,
      },
    });
  }
}
