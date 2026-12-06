import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

const prismaGlobal = globalThis as typeof globalThis & { ekPlannerAuthDb?: PrismaClient };

export function authDb() {
  const cached = prismaGlobal.ekPlannerAuthDb;
  // A hot-reloaded development server can still hold the pre-migration client.
  if (cached?.planShare) return cached;
  if (cached) void cached.$disconnect().catch(() => {});
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5_000 }) });
  prismaGlobal.ekPlannerAuthDb = db;
  return db;
}

export const sessionCookie = "ekplanner_session";
export const sessionSeconds = 7 * 24 * 60 * 60;
export const publicAccount = { id: true, email: true, role: true } as const;

export function hashSessionToken(token: string | undefined) {
  return token && /^[A-Za-z0-9_-]{43}$/.test(token)
    ? createHash("sha256").update(token).digest("hex")
    : null;
}

export function newSession() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    data: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + sessionSeconds * 1000),
    },
  };
}

export async function readSession(token: string | undefined) {
  const tokenHash = hashSessionToken(token);
  if (!tokenHash) return null;
  const session = await authDb().authSession.findUnique({
    where: { tokenHash, expiresAt: { gt: new Date() } },
    select: { account: { select: publicAccount } },
  });
  return session?.account ?? null;
}
