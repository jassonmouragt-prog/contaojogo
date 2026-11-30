import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, eq } from "drizzle-orm";
import { ScoutPanel } from "@/components/operator/scout-panel";
import { getMatch } from "@/domain/competitions/queries";
import { clockStateOf } from "@/domain/labels";
import { listMatchRoster } from "@/domain/match/queries";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/db";
import { matches } from "@/db/schema";

export const metadata = { title: "Campinho ao vivo — olheiro" };

async function Panel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePermission("match.operate", `/admin/jogos/${id}/campinho`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [owned] = await getDb().select({ id: matches.id }).from(matches).where(and(eq(matches.id, id), eq(matches.organizationId, actor.organizationId ?? "")));
  if (!owned) notFound();
  const m = await getMatch(id);
  if (!m) notFound();
  const roster = await listMatchRoster(m.competitionId, [m.homeId, m.awayId]);
  return (
    <>
      <div className="mx-auto mb-3 flex max-w-xl items-center justify-between text-xs text-muted-foreground">
        <span>Olheiro • {m.homeName} x {m.awayName}</span>
        <Link href={`/admin/jogos/${id}`} className="font-semibold hover:text-foreground">Painel do operador →</Link>
      </div>
      {!m.pitchEnabled && <p className="mx-auto mb-3 max-w-xl rounded-xl border border-brand-amber/50 bg-brand-amber/10 px-4 py-2 text-sm font-semibold text-brand-amber">O campinho está desligado para este jogo — o site não mostra. Ligue no painel do operador.</p>}
      <ScoutPanel matchId={m.id} futsal={m.modality === "FUTSAL"} live={m.status === "LIVE"} finished={m.status === "FINISHED" || m.status === "CONFIRMED" || m.period === "FINISHED"} home={{ id: m.homeId, name: m.homeName }} away={{ id: m.awayId, name: m.awayName }}
        clock={clockStateOf(m)} periodMinutes={m.periodMinutes} roster={roster.map((r) => ({ athleteId: r.athleteId, teamId: r.teamId, name: r.name, nickname: r.nickname }))} />
    </>
  );
}

export default function Page(props: PageProps<"/admin/jogos/[id]/campinho">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-xl animate-pulse rounded-2xl bg-card" />}>
      <Panel params={props.params} />
    </Suspense>
  );
}
