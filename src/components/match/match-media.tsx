"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Campinho OU transmissão do YouTube, um de cada vez, no mesmo espaço.
 * O vídeo só é carregado quando o torcedor escolhe vê-lo.
 */
export function MatchMedia({ pitch, videoId, title }: { pitch: ReactNode | null; videoId: string | null; title: string }) {
  const [view, setView] = useState<"pitch" | "video">(pitch ? "pitch" : "video");
  if (!pitch && !videoId) return null;
  const both = Boolean(pitch && videoId);
  return (
    <section aria-label="Acompanhe o jogo" className="space-y-2">
      {both && (
        <div role="tablist" aria-label="Como acompanhar" className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1">
          {([["pitch", "⚽ Campinho ao vivo"], ["video", "▶ Transmissão ao vivo"]] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}
              className={cn("h-11 rounded-lg text-sm font-extrabold uppercase", view === k ? (k === "video" ? "bg-brand-live text-white" : "bg-brand-green text-primary-foreground") : "text-muted-foreground hover:text-foreground")}>
              {label}
            </button>
          ))}
        </div>
      )}
      {view === "pitch" && pitch}
      {view === "video" && videoId && (
        <div className="overflow-hidden rounded-2xl border bg-black">
          <div className="flex items-center justify-between px-4 py-2 text-xs font-bold uppercase tracking-wide text-white">
            <span className="flex items-center gap-2"><span className="size-2 animate-pulse rounded-full bg-brand-live" />Transmissão ao vivo</span>
            <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener" className="text-white/60 hover:text-white">Abrir no YouTube ↗</a>
          </div>
          <div className="relative aspect-[5/3] w-full">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`}
              title={`Transmissão: ${title}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="absolute inset-0 size-full"
            />
          </div>
        </div>
      )}
    </section>
  );
}
