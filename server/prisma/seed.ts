import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/utils/hash";
import { PrismaClient, RoleEnum, StatusEnum } from "../generated/prisma";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

const DEFAULT_PASSWORD = process.env.SEED_PASSWORD || "Password123@";

const users = [
  { email: "admin@chess-predictor.com", name: "Administrator", role: RoleEnum.ADMIN },
  { email: "user@chess-predictor.com", name: "Chess Player", role: RoleEnum.USER },
];

// Runs on every container start (see Dockerfile), so it must stay idempotent:
// existing users are left untouched, which also keeps a changed password changed.
async function seedUsers() {
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  for (const user of users) {
    const existing = await prisma.user.findUnique({ where: { email: user.email }, select: { id: true } });
    if (existing) continue;

    await prisma.user.create({
      data: { ...user, passwordHash, status: StatusEnum.ACTIVE, verifiedAt: new Date() },
    });
    console.log(`✅ Seeded user ${user.email}`);
  }
}

async function main() {
  await seedUsers();
}

main()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
