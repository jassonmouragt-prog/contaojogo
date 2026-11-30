"use client";

import { useState } from "react";
import { ActionForm } from "@/components/admin/action-form";
import { SelectInput, SubmitButton, TextInput } from "@/components/admin/fields";
import { createGroup, createMatch, createPhase, deleteMatch, enrollTeam, setMatchScheduleStatus, updateMatch } from "@/domain/competitions/actions";
import { PHASE_TYPE_LABEL } from "@/domain/labels";

type Opt = { value: string; label: string };

export function PhaseForm({ competitionId }: { competitionId: string }) {
  return (
    <ActionForm action={createPhase} resetOnSuccess className="flex flex-wrap items-end gap-2">
      {(pending) => (
        <>
          <input type="hidden" name="competitionId" value={competitionId} />
          <TextInput label="Nova fase" name="name" required placeholder="Quartas de final" className="min-w-40 flex-1" />
          <SelectInput label="Tipo" name="type" options={Object.entries(PHASE_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
          <SubmitButton pending={pending}>Adicionar</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function GroupForm({ phases }: { phases: Opt[] }) {
  return (
    <ActionForm action={createGroup} resetOnSuccess className="flex flex-wrap items-end gap-2">
      {(pending) => (
        <>
          <SelectInput label="Fase" name="phaseId" options={phases} required />
          <TextInput label="Novo grupo" name="name" required placeholder="Grupo A" className="min-w-32 flex-1" />
          <SubmitButton pending={pending}>Adicionar</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function EnrollForm({ competitionId, teams, groups }: { competitionId: string; teams: Opt[]; groups: Opt[] }) {
  if (teams.length === 0) return <p className="text-sm text-muted-foreground">Todas as equipes cadastradas já estão inscritas.</p>;
  return (
    <ActionForm action={enrollTeam} resetOnSuccess className="flex flex-wrap items-end gap-2">
      {(pending) => (
        <>
          <input type="hidden" name="competitionId" value={competitionId} />
          <SelectInput label="Equipe" name="teamId" options={teams} placeholder="Escolha…" required className="min-w-44 flex-1" />
          {groups.length > 0 && <SelectInput label="Grupo" name="groupId" options={groups} placeholder="Sem grupo" />}
          <SubmitButton pending={pending}>Inscrever com elenco</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

/** Fases de mata-mata prontas; as que ainda não existem são criadas ao agendar. */
export const KNOCKOUT_PRESETS = ["Oitavas de final", "Quartas de final", "Semifinal", "Disputa de 3º lugar", "Final"];
function phaseChoices(phases: Opt[]): Opt[] {
  const names = new Set(phases.map((p) => p.label.toLowerCase()));
  return [...phases, ...KNOCKOUT_PRESETS.filter((n) => !names.has(n.toLowerCase())).map((n) => ({ value: `new:${n}`, label: n }))];
}

/** Mantém data/local preenchidos após agendar: facilita cadastrar a rodada inteira. */
export function MatchForm({ competitionId, teams, venues, phases, groups, futsal = false }: { competitionId: string; teams: Opt[]; venues: Opt[]; phases: Opt[]; groups: Opt[]; futsal?: boolean }) {
  if (teams.length < 2) return <p className="text-sm text-muted-foreground">Inscreva pelo menos duas equipes para agendar jogos.</p>;
  return (
    <ActionForm action={createMatch} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {(pending) => (
        <>
          <input type="hidden" name="competitionId" value={competitionId} />
          <SelectInput label="Mandante" name="homeTeamId" options={teams} placeholder="Escolha…" required />
          <SelectInput label="Visitante" name="awayTeamId" options={teams} placeholder="Escolha…" required />
          <TextInput label="Data e hora (Brasília)" name="scheduledAt" type="datetime-local" required />
          <SelectInput label="Local" name="venueId" options={venues} placeholder="A definir" />
          <SelectInput label="Fase" name="phaseId" options={phaseChoices(phases)} placeholder="Fase normal / rodada" />
          {groups.length > 0 && <SelectInput label="Grupo (se for fase de grupos)" name="groupId" options={groups} placeholder="—" />}
          <TextInput label="Rodada (opcional)" name="round" type="number" min={1} max={99} />
          {futsal ? (
            <>
              <TextInput label="1º árbitro" name="referee" placeholder="Nome do 1º árbitro" />
              <TextInput label="2º árbitro" name="assistant1" placeholder="Nome do 2º árbitro" />
              <TextInput label="Anotador" name="assistant2" placeholder="Nome do anotador" />
              <TextInput label="Cronometrista (mesário)" name="timekeeper" placeholder="Nome do cronometrista" />
            </>
          ) : (
            <>
              <TextInput label="Árbitro" name="referee" placeholder="Nome do árbitro" />
              <TextInput label="Auxiliar 1" name="assistant1" placeholder="Nome do 1º auxiliar" />
              <TextInput label="Auxiliar 2" name="assistant2" placeholder="Nome do 2º auxiliar" />
            </>
          )}
          <TextInput label="Transmissão ao vivo (link do YouTube, opcional)" name="youtubeUrl" type="url" placeholder="https://youtube.com/live/…" className="sm:col-span-2" />
          <div className="flex items-end"><SubmitButton pending={pending}>Agendar jogo</SubmitButton></div>
        </>
      )}
    </ActionForm>
  );
}

export type MatchEditValues = { id: string; status: string; homeId: string; awayId: string; scheduledAt: string; venueId: string | null; phaseId: string | null; groupId: string | null; round: number | null; refereeName: string | null; youtubeUrl: string | null };

/** Editar e excluir jogo (na lista de jogos da competição). */
export function MatchEditControls({ m, teams, venues, phases, groups }: { m: MatchEditValues; teams: Opt[]; venues: Opt[]; phases: Opt[]; groups: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const notStarted = m.status === "SCHEDULED" || m.status === "POSTPONED" || m.status === "CANCELLED";
  return (
    <>
      <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-md border px-2 py-1 text-[11px] font-semibold hover:bg-muted">{open ? "Fechar" : "Editar"}</button>
      {notStarted && (confirm ? (
        <ActionForm action={deleteMatch} compact>
          {(pending) => (
            <span className="flex gap-1">
              <input type="hidden" name="matchId" value={m.id} />
              <button disabled={pending} className="rounded-md bg-destructive px-2 py-1 text-[11px] font-bold text-white disabled:opacity-50">Confirmar exclusão</button>
              <button type="button" onClick={() => setConfirm(false)} className="rounded-md border px-2 py-1 text-[11px]">Não</button>
            </span>
          )}
        </ActionForm>
      ) : <button type="button" onClick={() => setConfirm(true)} className="rounded-md border border-destructive/50 px-2 py-1 text-[11px] font-semibold text-destructive">Excluir</button>)}
      {open && (
        <div className="basis-full rounded-xl border bg-muted/30 p-4">
          <ActionForm action={updateMatch} onSuccess={() => setOpen(false)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(pending) => (
              <>
                <input type="hidden" name="matchId" value={m.id} />
                <SelectInput label="Mandante" name="homeTeamId" options={teams} defaultValue={m.homeId} disabled={!notStarted} />
                <SelectInput label="Visitante" name="awayTeamId" options={teams} defaultValue={m.awayId} disabled={!notStarted} />
                <TextInput label="Data e hora (Brasília)" name="scheduledAt" type="datetime-local" required defaultValue={m.scheduledAt} />
                <SelectInput label="Local" name="venueId" options={venues} placeholder="A definir" defaultValue={m.venueId ?? ""} />
                <SelectInput label="Fase" name="phaseId" options={phaseChoices(phases)} placeholder="Fase normal / rodada" defaultValue={m.phaseId ?? ""} />
                {groups.length > 0 && <SelectInput label="Grupo" name="groupId" options={groups} placeholder="—" defaultValue={m.groupId ?? ""} />}
                <TextInput label="Rodada" name="round" type="number" min={1} max={99} defaultValue={m.round ?? ""} />
                <TextInput label="Arbitragem (como aparece no site)" name="refereeName" className="sm:col-span-2" defaultValue={m.refereeName ?? ""} placeholder="Fulano (árbitro) · Ciclano e Beltrano (auxiliares)" />
                <TextInput label="Transmissão ao vivo (link do YouTube)" name="youtubeUrl" type="url" className="sm:col-span-2" defaultValue={m.youtubeUrl ?? ""} placeholder="https://youtube.com/live/…" />
                <div className="flex items-end"><SubmitButton pending={pending}>Salvar jogo</SubmitButton></div>
              </>
            )}
          </ActionForm>
          {!notStarted && <p className="mt-2 text-xs text-muted-foreground">Jogo já iniciado: os times não mudam. Placar e lances se corrigem na súmula (botão Súmula).</p>}
        </div>
      )}
    </>
  );
}

export function MatchStatusActions({ matchId, status }: { matchId: string; status: string }) {
  const options =
    status === "SCHEDULED"
      ? [{ to: "POSTPONED", label: "Adiar" }, { to: "CANCELLED", label: "Cancelar" }]
      : status === "POSTPONED" || status === "CANCELLED"
        ? [{ to: "SCHEDULED", label: "Reativar" }]
        : [];
  return (
    <div className="flex gap-1">
      {options.map((o) => (
        <ActionForm key={o.to} action={setMatchScheduleStatus} compact>
          {(pending) => (
            <>
              <input type="hidden" name="matchId" value={matchId} />
              <input type="hidden" name="status" value={o.to} />
              <button disabled={pending} className="rounded-md border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50">
                {o.label}
              </button>
            </>
          )}
        </ActionForm>
      ))}
    </div>
  );
}
