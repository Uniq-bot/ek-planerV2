import { NextRequest } from "next/server";
import { z } from "zod";
import { authDb, readSession, sessionCookie } from "@/lib/auth/server";
import { isJson, readBody, reply, sameOrigin } from "@/lib/auth/http";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import type { Prisma } from "@/lib/generated/prisma/client";

const maxShareBytes = 6 * 1024 * 1024;
const envelope = z.strictObject({
  architectEmail: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  project: z.unknown(),
});

export async function GET(request: NextRequest) {
  try {
    const account = await readSession(request.cookies.get(sessionCookie)?.value);
    if (!account) return reply({ error: "Sign in to view shared plans." }, 401);
    if (account.role !== "ARCHITECT") return reply({ error: "Shared plans are available to architects." }, 403);
    const db = authDb();
    const id = request.nextUrl.searchParams.get("id");
    if (id !== null) {
      const share = await db.planShare.findFirst({
        where: { id, recipientId: account.id },
        select: { project: true },
      });
      return share ? reply(share) : reply({ error: "Shared plan not found." }, 404);
    }
    const shares = await db.planShare.findMany({
      where: { recipientId: account.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, title: true, createdAt: true, sender: { select: { email: true } } },
    });
    return reply({ shares });
  } catch {
    return reply({ error: "Could not load shared plans. Try again shortly." }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ error: "Request origin is not allowed." }, 403);
  if (!isJson(request)) return reply({ error: "Expected a JSON request." }, 415);
  try {
    const account = await readSession(request.cookies.get(sessionCookie)?.value);
    if (!account) return reply({ error: "Sign in to share a plan." }, 401);
    if (account.role !== "CLIENT") return reply({ error: "This sharing action is available to clients." }, 403);
    if (Number(request.headers.get("content-length")) > maxShareBytes) {
      return reply({ error: "This plan exceeds the 6 MB share limit." }, 413);
    }
    const input = envelope.safeParse(await readBody(request, maxShareBytes));
    if (!input.success) return reply({ error: "Enter an architect’s email and send a plan under 6 MB." }, 400);

    const project = ProjectDataSchema.safeParse(input.data.project);
    if (!project.success) return reply({ error: "This plan could not be read. Try again after saving it locally." }, 400);

    const db = authDb();
    const recipient = await db.account.findUnique({
      where: { email: input.data.architectEmail, role: "ARCHITECT" },
      select: { id: true },
    });
    if (!recipient) return reply({ error: "No architect account was found for this email." }, 404);

    const recent = await db.planShare.count({
      where: { senderId: account.id, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } },
    });
    if (recent >= 10) return reply({ error: "You’ve reached the hourly share limit. Try again later." }, 429);
    const share = await db.planShare.create({
      data: {
        senderId: account.id,
        recipientId: recipient.id,
        title: [...project.data.name].slice(0, 160).join("") || "Untitled plan",
        project: JSON.parse(JSON.stringify(project.data)) as Prisma.InputJsonObject,
      },
      select: { id: true },
    });
    return reply(share, 201);
  } catch {
    return reply({ error: "Could not share this plan. Try again shortly." }, 503);
  }
}
