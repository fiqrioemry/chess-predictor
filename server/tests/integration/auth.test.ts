// Integration tests for the auth endpoints: login, refresh-token and me.
//
//   bun --env-file=.env.development test tests/integration/auth.test.ts
//
// Needs the Postgres and Redis from .env.development. Creates its own throwaway users and
// removes them in afterAll (sessions and logs cascade).

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { Hono } from "hono";
import { pgsql } from "@/lib/database";
import { redisConfig } from "@/config/env";
import { hashPassword } from "@/utils/hash";
import authRoutes from "@/routes/v1/auth.route";
import { RoleEnum, StatusEnum } from "generated/prisma";
import { errorHandler } from "@/middlewares/error.middleware";

const app = new Hono();
app.route("/auth", authRoutes);
app.onError(errorHandler);

const run = crypto.randomUUID();
const password = "Auth-Test-123!";
const email = (name: string) => `test-${name}-${run}@example.test`;
const SESSION_COOKIE = redisConfig.TOKEN_PREFIX_DEFAULT;
const lifetimeMs = redisConfig.SESSION_EXP_IN * 1000;
const DAY = 24 * 60 * 60 * 1000;

const created: string[] = [];
let userId: string;

async function createUser(name: string, data: { role?: RoleEnum; status?: StatusEnum; verified?: boolean; deletedAt?: Date } = {}) {
  const user = await pgsql.user.create({
    data: {
      email: email(name),
      name: `Auth Tester ${name}`,
      role: data.role ?? RoleEnum.USER,
      status: data.status ?? StatusEnum.ACTIVE,
      verifiedAt: data.verified === false ? null : new Date(),
      deletedAt: data.deletedAt,
      passwordHash: await hashPassword(password),
    },
  });
  created.push(user.id);
  return user;
}

beforeAll(async () => {
  userId = (await createUser("main")).id;
});

afterAll(async () => {
  await pgsql.user.deleteMany({ where: { id: { in: created } } });
  await pgsql.$disconnect();
});

const postJson = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

// The login rate limiter also sets a guest_id cookie, so pick the session cookie by name.
const sessionCookie = (res: Response) => res.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`));

async function login(name = "main") {
  const res = await postJson("/auth/login", { email: email(name), password });
  expect(res.status).toBe(200);
  const setCookie = sessionCookie(res)!;
  const session = await pgsql.session.findFirstOrThrow({ where: { userId }, orderBy: { createdAt: "desc" } });
  return { res, setCookie, cookie: setCookie.split(";")[0], session };
}

describe("POST /auth/login", () => {
  test("returns the user and a token, sets an httpOnly session cookie, and records the login", async () => {
    const { res, setCookie, session } = await login();
    const body = await res.json();

    expect(body.success).toBe(true);
    expect(body.data.user).toEqual({ id: userId, name: "Auth Tester main", role: "USER", email: email("main") });
    expect(typeof body.data.token).toBe("string");
    expect(JSON.stringify(body)).not.toContain("passwordHash");

    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain(`Max-Age=${redisConfig.SESSION_EXP_IN}`);

    const user = await pgsql.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.lastLogin).not.toBeNull();
    expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now() + lifetimeMs - 60_000);
    expect(await pgsql.userActivityLog.count({ where: { userId, action: "login" } })).toBeGreaterThan(0);
  });

  test("wrong password and unknown email give the same INVALID_CREDENTIALS answer", async () => {
    const wrong = await postJson("/auth/login", { email: email("main"), password: "nope" });
    const unknown = await postJson("/auth/login", { email: email("nobody"), password });

    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.code).toBe("INVALID_CREDENTIALS");
    }
  });

  test("rejects an invalid body with per-field errors", async () => {
    const res = await postJson("/auth/login", { email: "not-an-email" });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
    expect(body.errors.email).toBeDefined();
    expect(body.errors.password).toBeDefined();
  });

  test("an unverified user cannot log in", async () => {
    await createUser("unverified", { verified: false });
    const res = await postJson("/auth/login", { email: email("unverified"), password });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("EMAIL_NOT_VERIFIED");
  });

  test("a banned user cannot log in", async () => {
    await createUser("banned", { status: StatusEnum.BANNED });
    const res = await postJson("/auth/login", { email: email("banned"), password });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("ACCOUNT_BANNED");
  });

  test("a soft-deleted user cannot log in", async () => {
    await createUser("deleted", { deletedAt: new Date() });
    const res = await postJson("/auth/login", { email: email("deleted"), password });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("INVALID_CREDENTIALS");
  });
});

describe("GET /auth/me", () => {
  test("returns the profile and the permissions of the role", async () => {
    const { cookie } = await login();
    const res = await app.request("/auth/me", { headers: { Cookie: cookie } });
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.user).toMatchObject({ id: userId, email: email("main"), role: "USER", status: "ACTIVE" });
    expect(data.permissions).toEqual(["prediction.use"]);
    expect(JSON.stringify(data)).not.toContain("passwordHash");
  });

  test("an ADMIN gets the wildcard permission", async () => {
    const admin = await createUser("admin", { role: RoleEnum.ADMIN });
    const loginRes = await postJson("/auth/login", { email: email("admin"), password });
    const cookie = sessionCookie(loginRes)!.split(";")[0];

    const res = await app.request("/auth/me", { headers: { Cookie: cookie } });
    const { data } = await res.json();
    expect(data.user.id).toBe(admin.id);
    expect(data.permissions).toEqual(["*"]);
  });

  test("401 without a cookie", async () => {
    const res = await app.request("/auth/me");
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.code).toBe("UNAUTHORIZED");
  });

  test("401 with a garbage token", async () => {
    const res = await app.request("/auth/me", { headers: { Cookie: `${SESSION_COOKIE}=not-a-jwt` } });
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("INVALID_TOKEN");
  });

  test("401 once the session row is gone (revoked)", async () => {
    const { cookie, session } = await login();
    await pgsql.session.delete({ where: { id: session.id } });
    const res = await app.request("/auth/me", { headers: { Cookie: cookie } });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.message).toBe("Session has been revoked");
    expect(body.code).toBe("SESSION_REVOKED");
  });

  test("401 once the session has expired", async () => {
    const { cookie, session } = await login();
    await pgsql.session.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await app.request("/auth/me", { headers: { Cookie: cookie } });
    expect(res.status).toBe(401);
  });

  test("403 for a user banned after logging in", async () => {
    const banned = await createUser("banned-later");
    const loginRes = await postJson("/auth/login", { email: email("banned-later"), password });
    const cookie = sessionCookie(loginRes)!.split(";")[0];
    await pgsql.user.update({ where: { id: banned.id }, data: { status: StatusEnum.BANNED } });

    const res = await app.request("/auth/me", { headers: { Cookie: cookie } });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("ACCOUNT_BANNED");
  });

  test("401 for a user soft-deleted after logging in", async () => {
    const gone = await createUser("deleted-later");
    const loginRes = await postJson("/auth/login", { email: email("deleted-later"), password });
    const cookie = sessionCookie(loginRes)!.split(";")[0];
    await pgsql.user.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });

    const res = await app.request("/auth/me", { headers: { Cookie: cookie } });
    expect(res.status).toBe(401);
  });
});

describe("POST /auth/refresh-token", () => {
  test("restarts the full lifetime and issues a fresh cookie", async () => {
    const { cookie, session } = await login();
    // Pretend 3 days of the 7 are gone.
    await pgsql.session.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() + lifetimeMs - 3 * DAY) } });

    const res = await postJson("/auth/refresh-token", {}, { Cookie: cookie });
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(typeof data.token).toBe("string");
    expect(new Date(data.expiredAt).getTime()).toBeGreaterThan(Date.now() + lifetimeMs - 60_000);

    const renewed = await pgsql.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(renewed.expiresAt.getTime()).toBeGreaterThan(Date.now() + lifetimeMs - 60_000);

    const setCookie = sessionCookie(res)!;
    expect(setCookie).toContain("HttpOnly");
    // The new cookie is a working session.
    const me = await app.request("/auth/me", { headers: { Cookie: setCookie.split(";")[0] } });
    expect(me.status).toBe(200);
  });

  test("401 without a session", async () => {
    const res = await postJson("/auth/refresh-token", {});
    expect(res.status).toBe(401);
  });
});

describe("sliding expiry in protect", () => {
  test("a request on a session that has run down renews it", async () => {
    const { cookie, session } = await login();
    await pgsql.session.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() + 2 * DAY) } });

    const res = await app.request("/auth/me", { headers: { Cookie: cookie } });
    expect(res.status).toBe(200);
    expect(sessionCookie(res)).toBeDefined();

    const renewed = await pgsql.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(renewed.expiresAt.getTime()).toBeGreaterThan(Date.now() + lifetimeMs - 60_000);
  });
});
