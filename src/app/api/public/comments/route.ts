import { and, desc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db";
import { matchComments, user } from "@/db/schema";

/** Últimos comentários do jogo. GET /api/public/comments?match=uuid */
export async function GET(req: Request) {
  await connection();
  const id = new URL(req.url).searchParams.get("match") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ comments: [] });
  const rows = await getDb()
    .select({ id: matchComments.id, body: matchComments.body, createdAt: matchComments.createdAt, name: user.name })
    .from(matchComments).innerJoin(user, eq(user.id, matchComments.userId))
    .where(and(eq(matchComments.matchId, id), eq(matchComments.hidden, false)))
    .orderBy(desc(matchComments.createdAt)).limit(80);
  return Response.json({ comments: rows }, { headers: { "Cache-Control": "no-store" } });
}
