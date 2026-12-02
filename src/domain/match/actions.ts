"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { competitionPhases, competitions, matchEvents, matchStats, matches, rosterEntries } from "@/db/schema";
import { recomputeScore } from "@/domain/match/core";
import { recordAudit } from "@/domain/audit/record";
import { canTransition } from "@/domain/match/rules";
import { type ActionResult, fail, requireOrg } from "@/domain/shared/action-helpers";
import { authorizeAction } from "@/lib/auth/session";
import { publishMatchUpdate } from "@/lib/realtime";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function lockMatch(tx: Tx, matchId: string, org: string) {
  const [m] = await tx
    .select({ match: matches, periodMinutes: competitions.periodMinutes, phaseType: competitionPhases.type })
    .from(matches)
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .leftJoin(competitionPhases, eq(competitionPhases.id, matches.phaseId))
    .where(and(eq(matches.id, matchId), eq(matches.organizationId, org)))
    .for("update", { of: matches });
  return m ?? null;
}

/** Chamado após o commit: revalida páginas e avisa o realtime. */
function revalidateMatch(id: string) {
  void publishMatchUpdate(id, Date.now());
  revalidatePath(`/admin/jogos/${id}`);
  revalidatePath(`/jogos/${id}`);
  revalidatePath("/");
}


/** Operador encerra a súmula (exige 2º tempo encerrado e estatísticas lançadas). */
export async function finishMatch(input: { matchId: string }): Promise<ActionResult> {
  const actor = await authorizeAction("match.operate");
  const org = requireOrg(actor);
  const p = z.object({ matchId: z.uuid() }).safeParse(input);
  if (!p.success) return fail("Dados inválidos.");
  const res = await getDb().transaction(async (tx) => {
    const row = await lockMatch(tx, p.data.matchId, org);
    if (!row) return fail("Jogo não encontrado.");
    const m = row.match;
    if (!canTransition(m.status, "FINISHED")) return fail("O jogo não está em andamento.");
    if (m.period !== "FINISHED") return fail("Encerre o 2º tempo no cronômetro antes de fechar a súmula.");
    if (row.phaseType === "KNOCKOUT" && m.homeScore === m.awayScore && (m.homePens == null || m.homePens === m.awayPens))
      return fail("Jogo de mata-mata empatado: registre a disputa de pênaltis até ter um vencedor.");
    const stats = await tx.select().from(matchStats).where(eq(matchStats.matchId, m.id));
    if (stats.length < 2) return fail("Lance as estatísticas finais das duas equipes.");
    await tx.update(matches).set({ status: "FINISHED", version: m.version + 1 }).where(eq(matches.id, m.id));
    await recordAudit(tx, { organizationId: org, actorUserId: actor.id, action: "match.finished", entityType: "match", entityId: m.id, after: { homeScore: m.homeScore, awayScore: m.awayScore } });
    return { ok: true, message: "Súmula encerrada. Aguardando conferência do administrador." };
  });
  revalidateMatch(p.data.matchId);
  return res;
}

/** Administrador confere e confirma: só então o resultado alimenta a classificação. */
export async function confirmMatch(input: { matchId: string; reopen?: boolean }): Promise<ActionResult> {
  const actor = await authorizeAction("match.confirm");
  const org = requireOrg(actor);
  const p = z.object({ matchId: z.uuid(), reopen: z.boolean().optional() }).safeParse(input);
  if (!p.success) return fail("Dados inválidos.");
  const res = await getDb().transaction(async (tx) => {
    const row = await lockMatch(tx, p.data.matchId, org);
    if (!row) return fail("Jogo não encontrado.");
    const m = row.match;
    const to = p.data.reopen ? "LIVE" : "CONFIRMED";
    if (!canTransition(m.status, to)) return fail("Situação do jogo não permite esta ação.");
    await tx
      .update(matches)
      .set(p.data.reopen ? { status: "LIVE", version: m.version + 1 } : { status: "CONFIRMED", confirmedAt: new Date(), confirmedBy: actor.id, version: m.version + 1 })
      .where(eq(matches.id, m.id));
    await recordAudit(tx, { organizationId: org, actorUserId: actor.id, action: p.data.reopen ? "match.reopened" : "match.confirmed", entityType: "match", entityId: m.id, after: { homeScore: m.homeScore, awayScore: m.awayScore } });
    return { ok: true, message: p.data.reopen ? "Súmula reaberta para correção." : "Resultado confirmado e publicado." };
  });
  revalidateMatch(p.data.matchId);
  return res;
}

const editEventSchema = z.object({
  matchId: z.uuid(),
  eventId: z.uuid(),
  teamId: z.uuid().optional(),
  athleteId: z.uuid().nullable(),
  minute: z.number().int().min(0).max(200),
  ownGoal: z.boolean().optional(),
  penalty: z.boolean().optional(),
});

/** Corrige um lance já lançado (jogador, minuto, contra/pênalti) sem precisar anular e relançar. */
export async function editMatchEvent(input: z.input<typeof editEventSchema>): Promise<ActionResult> {
  const actor = await authorizeAction("match.operate");
  const org = requireOrg(actor);
  const p = editEventSchema.safeParse(input);
  if (!p.success) return fail("Dados inválidos.");
  const d = p.data;
  const res = await getDb().transaction(async (tx) => {
    const [m] = await tx.select().from(matches).where(and(eq(matches.id, d.matchId), eq(matches.organizationId, org))).for("update");
    if (!m) return fail("Jogo não encontrado.");
    const [e] = await tx.select().from(matchEvents).where(and(eq(matchEvents.id, d.eventId), eq(matchEvents.matchId, m.id)));
    if (!e) return fail("Lance não encontrado.");
    const teamId = d.teamId ?? e.teamId;
    if (teamId !== m.homeTeamId && teamId !== m.awayTeamId) return fail("Equipe não pertence ao jogo.");
    if (d.athleteId) {
      const [r] = await tx.select({ id: rosterEntries.id }).from(rosterEntries).where(and(eq(rosterEntries.competitionId, m.competitionId), eq(rosterEntries.teamId, teamId), eq(rosterEntries.athleteId, d.athleteId)));
      if (!r) return fail("Jogador fora do elenco desta equipe na competição.");
    }
    const detail = { ...e.detail, ...(e.type === "GOAL" ? { ownGoal: d.ownGoal ?? e.detail.ownGoal, penalty: d.penalty ?? e.detail.penalty } : {}) };
    await tx.update(matchEvents).set({ teamId, athleteId: d.athleteId, minute: d.minute, detail }).where(eq(matchEvents.id, e.id));
    if (e.type === "GOAL") await recomputeScore(tx, m);
    await tx.update(matches).set({ version: m.version + 1 }).where(eq(matches.id, m.id));
    await recordAudit(tx, { organizationId: org, actorUserId: actor.id, action: "match.event_edited", entityType: "match", entityId: m.id, before: { athleteId: e.athleteId, minute: e.minute, detail: e.detail }, after: d });
    return { ok: true, message: "Lance corrigido." } as ActionResult;
  });
  revalidatePath(`/admin/jogos/${d.matchId}`);
  revalidatePath(`/jogos/${d.matchId}`);
  revalidatePath("/campeonatos", "layout");
  return res;
}

/** Liga/desliga o campinho ao vivo do jogo (sem olheiro, desligue). */
export async function setPitchEnabled(input: { matchId: string; enabled: boolean }): Promise<ActionResult> {
  const actor = await authorizeAction("match.operate");
  const org = requireOrg(actor);
  const p = z.object({ matchId: z.uuid(), enabled: z.boolean() }).safeParse(input);
  if (!p.success) return fail("Dados inválidos.");
  const [row] = await getDb().update(matches).set({ pitchEnabled: p.data.enabled }).where(and(eq(matches.id, p.data.matchId), eq(matches.organizationId, org))).returning({ id: matches.id });
  if (!row) return fail("Jogo não encontrado.");
  await recordAudit(getDb(), { organizationId: org, actorUserId: actor.id, action: p.data.enabled ? "match.pitch_on" : "match.pitch_off", entityType: "match", entityId: row.id });
  revalidatePath(`/admin/jogos/${p.data.matchId}`);
  revalidatePath(`/jogos/${p.data.matchId}`);
  return { ok: true, message: p.data.enabled ? "Campinho ligado no site." : "Campinho desligado no site." };
}

/** Operador cola/remove o link da transmissão do YouTube na hora do jogo. */
export async function setMatchYoutube(input: { matchId: string; url: string }): Promise<ActionResult> {
  const actor = await authorizeAction("match.operate");
  const org = requireOrg(actor);
  const p = z.object({ matchId: z.uuid(), url: z.string().trim().max(300) }).safeParse(input);
  if (!p.success) return fail("Dados inválidos.");
  const { youtubeId } = await import("@/lib/youtube");
  if (p.data.url && !youtubeId(p.data.url)) return fail("Link do YouTube inválido. Cole o link do vídeo ou da live.");
  const [row] = await getDb().update(matches).set({ youtubeUrl: p.data.url || null }).where(and(eq(matches.id, p.data.matchId), eq(matches.organizationId, org))).returning({ id: matches.id });
  if (!row) return fail("Jogo não encontrado.");
  await recordAudit(getDb(), { organizationId: org, actorUserId: actor.id, action: "match.youtube_set", entityType: "match", entityId: row.id, after: { url: p.data.url || null } });
  revalidatePath(`/admin/jogos/${p.data.matchId}`);
  revalidatePath(`/jogos/${p.data.matchId}`);
  return { ok: true, message: p.data.url ? "Transmissão do YouTube ligada no site." : "Transmissão removida." };
}
