"use client";

import { ActionForm } from "@/components/admin/action-form";
import { updateOrganization } from "@/domain/organization/actions";

export function OrganizationForm({ name, instagramUrl }: { name: string; instagramUrl: string | null }) {
  return (
    <ActionForm action={updateOrganization} className="max-w-md space-y-2 rounded-xl border bg-card p-4">
      {(pending) => (
        <>
          <label htmlFor="name" className="text-sm font-semibold">Nome da organização</label>
          <input id="name" name="name" defaultValue={name} required minLength={2} maxLength={80}
            className="h-10 w-full rounded-lg border bg-background px-3 text-sm" />
          <label htmlFor="instagramUrl" className="block pt-2 text-sm font-semibold">Instagram (botão na tela inicial)</label>
          <input id="instagramUrl" name="instagramUrl" type="url" defaultValue={instagramUrl ?? ""} placeholder="https://www.instagram.com/perfil/"
            className="h-10 w-full rounded-lg border bg-background px-3 text-sm" />
          <p className="text-xs text-muted-foreground">Deixe vazio para esconder o botão.</p>
          <button disabled={pending} className="h-9 rounded-lg bg-brand-amber px-4 text-sm font-bold text-black disabled:opacity-50">
            {pending ? "Salvando…" : "Salvar"}
          </button>
        </>
      )}
    </ActionForm>
  );
}
