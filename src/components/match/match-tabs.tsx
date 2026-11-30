"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Abas da página do jogo: Resumo (estatísticas e lances) e Comentários. */
export function MatchTabs({ summary, comments }: { summary: ReactNode; comments: ReactNode }) {
  const [tab, setTab] = useState<"summary" | "comments">("summary");
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Seções do jogo" className="flex gap-1 border-b">
        {([["summary", "Resumo"], ["comments", "💬 Comentários"]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("-mb-px h-11 border-b-2 px-4 text-sm font-bold", tab === k ? "border-brand-green text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {label}
          </button>
        ))}
      </div>
      <div hidden={tab !== "summary"} className="space-y-5">{summary}</div>
      <div hidden={tab !== "comments"}>{comments}</div>
    </div>
  );
}
