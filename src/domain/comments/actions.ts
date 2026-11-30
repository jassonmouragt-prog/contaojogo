"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db";
import { competitions, matchComments, matches } from "@/db/schema";
import { recordAudit } from "@/domain/audit/record";
import { type ActionResult, fail } from "@/domain/shared/action-helpers";
import { authorizeAction, getCurrentUser } from "@/lib/auth/session";
import { clientKey, rateLimit } from "@/lib/rate-limit";

/** Torcedor comenta o jogo (precisa estar logado). */
export async function postComment(input: { matchId: string; body: string }): Promise<ActionResult> {
  const u = await getCurrentUser();
  if (!u) return fail("Entre na sua conta para comentar.");
  const p = z.object({ matchId: z.uuid(), body: z.string().trim().min(1, "Escreva o comentário.").max(500, "Máximo de 500 caracteres.") }).safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Comentário inválido.");
  const h = await headers();
  if (!rateLimit(`comment:${u.id}`, 5, 60_000) || !rateLimit(`comment-ip:${clientKey(h)}`, 15, 60_000)) return fail("Calma! Aguarde alguns segundos para comentar de novo.");
  const [m] = await getDb().select({ id: matches.id }).from(matches).innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .where(and(eq(matches.id, p.data.matchId), eq(competitions.published, true)));
  if (!m) return fail("Jogo não encontrado.");
  await getDb().insert(matchComments).values({ matchId: m.id, userId: u.id, body: p.data.body });
  return { ok: true, message: "Comentário publicado." };
}

/** Moderação: operador/admin esconde comentário ofensivo. */
export async function hideComment(input: { commentId: string }): Promise<ActionResult> {
  const actor = await authorizeAction("match.operate");
  const id = z.uuid().safeParse(input.commentId);
  if (!id.success) return fail("Comentário inválido.");
  const [row] = await getDb().update(matchComments).set({ hidden: true }).where(eq(matchComments.id, id.data)).returning({ id: matchComments.id, matchId: matchComments.matchId });
  if (!row) return fail("Comentário não encontrado.");
  await recordAudit(getDb(), { organizationId: actor.organizationId, actorUserId: actor.id, action: "comment.hidden", entityType: "match", entityId: row.matchId, after: { commentId: row.id } });
  return { ok: true, message: "Comentário removido." };
}
