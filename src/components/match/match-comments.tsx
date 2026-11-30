"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { hideComment, postComment } from "@/domain/comments/actions";

type Comment = { id: string; body: string; createdAt: string; name: string };

const ago = (iso: string, now: number) => {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return new Date(iso).toLocaleDateString("pt-BR");
};

/** Comentários do jogo: lista (atualiza sozinha) + caixa para comentar. */
export function MatchComments({ matchId, loggedIn, canModerate }: { matchId: string; loggedIn: boolean; canModerate: boolean }) {
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [now, setNow] = useState(0);
  const [pending, start] = useTransition();

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/public/comments?match=${matchId}`, { cache: "no-store" });
      const { comments } = (await r.json()) as { comments: Comment[] };
      setList(comments); setNow(Date.now());
    } catch { /* tenta depois */ }
  }, [matchId]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 10_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await postComment({ matchId, body: text });
      if (!r?.ok) { toast.error(r?.message ?? "Erro ao comentar."); return; }
      setText("");
      await load();
    });
  }

  return (
    <div className="space-y-3">
      {loggedIn ? (
        <form onSubmit={send} className="space-y-2">
          <label htmlFor={`c-${matchId}`} className="sr-only">Seu comentário</label>
          <textarea id={`c-${matchId}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} required placeholder="Comente o jogo…"
            className="w-full resize-none rounded-xl border bg-background p-3 text-base focus-visible:border-brand-green focus-visible:outline-none" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">{text.length}/500 · Respeite todos. Comentários ofensivos são removidos.</span>
            <button disabled={pending || !text.trim()} className="h-10 rounded-lg bg-brand-green px-4 text-sm font-bold text-primary-foreground disabled:opacity-50">{pending ? "Enviando…" : "Comentar"}</button>
          </div>
        </form>
      ) : (
        <p className="rounded-xl border bg-background p-3 text-sm">
          <Link href={`/entrar?next=/jogos/${matchId}`} className="font-bold text-brand-green">Entre</Link> ou{" "}
          <Link href={`/cadastro?next=/jogos/${matchId}`} className="font-bold text-brand-green">crie sua conta grátis</Link> para comentar.
        </p>
      )}
      {list === null ? <div className="h-20 animate-pulse rounded-xl bg-muted" /> : list.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Ninguém comentou ainda. Seja o primeiro!</p>
      ) : (
        <ul className="divide-y">
          {list.map((c) => (
            <li key={c.id} className="flex gap-3 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-green/15 text-sm font-black uppercase text-brand-green">{c.name.slice(0, 1)}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs"><span className="font-bold">{c.name}</span> <span className="text-muted-foreground">· {ago(c.createdAt, now)}</span></p>
                <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
              </div>
              {canModerate && (
                <button type="button" onClick={() => start(async () => { const r = await hideComment({ commentId: c.id }); if (r?.ok) { toast.success(r.message); await load(); } })}
                  className="h-8 shrink-0 rounded border border-destructive/50 px-2 text-[11px] font-semibold text-destructive">Remover</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
