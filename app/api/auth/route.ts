import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/lib/generated/prisma/client";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  authDb, hashSessionToken, newSession, publicAccount, readSession, sessionCookie, sessionSeconds,
} from "@/lib/auth/server";
import { isJson, readBody, reply, sameOrigin } from "@/lib/auth/http";
import { startAuthAttempt } from "@/lib/auth/throttle";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const actions = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("signup"), email, password: z.string().min(12).max(128) }),
  z.strictObject({ action: z.literal("signin"), email, password: z.string().min(1).max(128) }),
  z.strictObject({ action: z.literal("signout") }),
]);

function cookie(response: NextResponse, token: string, maxAge: number) {
  response.cookies.set(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return response;
}

const unavailable = () => reply({ error: "Account service is unavailable. You can still use the planner as a guest." }, 503);

export async function GET(request: NextRequest) {
  try {
    return reply({ account: await readSession(request.cookies.get(sessionCookie)?.value) });
  } catch {
    return unavailable();
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ error: "Request origin is not allowed." }, 403);
  if (!isJson(request)) {
    return reply({ error: "Expected a JSON request." }, 415);
  }

  const raw = await readBody(request);
  const parsed = actions.safeParse(raw);
  if (!parsed.success) {
    return reply({ error: "Enter a valid email and password. New passwords need at least 12 characters." }, 400);
  }
  const data = parsed.data;
  const previousToken = hashSessionToken(request.cookies.get(sessionCookie)?.value);
  if (data.action === "signout") {
    try {
      if (previousToken) await authDb().authSession.deleteMany({ where: { tokenHash: previousToken } });
      return cookie(reply({ account: null }), "", 0);
    } catch {
      return unavailable();
    }
  }

  const release = startAuthAttempt(data.email, data.action);
  if (!release) return reply({ error: "Too many attempts. Try again in a few minutes." }, 429);

  try {
    const db = authDb();
    const session = newSession();
    if (data.action === "signup") {
      const passwordHash = await hashPassword(data.password);
      const account = await db.$transaction(async (tx) => {
        const created = await tx.account.create({
          data: { email: data.email, passwordHash, role: "CLIENT", sessions: { create: session.data } },
          select: publicAccount,
        });
        if (previousToken) await tx.authSession.deleteMany({ where: { tokenHash: previousToken } });
        return created;
      });
      return cookie(reply({ account }, 201), session.token, sessionSeconds);
    }

    const account = await db.account.findUnique({
      where: { email: data.email },
      select: { ...publicAccount, passwordHash: true },
    });
    if (!(await verifyPassword(data.password, account?.passwordHash)) || !account) {
      return reply({ error: "Email or password is incorrect." }, 401);
    }
    await db.$transaction([
      db.authSession.deleteMany({ where: { accountId: account.id, expiresAt: { lte: new Date() } } }),
      ...(previousToken ? [db.authSession.deleteMany({ where: { tokenHash: previousToken } })] : []),
      db.authSession.create({ data: { ...session.data, accountId: account.id } }),
    ]);
    return cookie(reply({
      account: { id: account.id, email: account.email, role: account.role },
    }), session.token, sessionSeconds);
  } catch (error) {
    if (data.action === "signup" && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return reply({ error: "Could not create this account. If you already have one, sign in." }, 409);
    }
    return unavailable();
  } finally {
    release();
  }
}
