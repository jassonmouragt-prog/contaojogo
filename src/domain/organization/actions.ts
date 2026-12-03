"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { organizations } from "@/db/schema";
import { recordAudit } from "@/domain/audit/record";
import { authorizeAction } from "@/lib/auth/session";
import type { ActionResult } from "@/domain/users/actions";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  instagramUrl: z.string().trim().max(200).refine((v) => v === "" || /^https:\/\/(www\.)?instagram\.com\/[\w.]+\/?/.test(v), "Link do Instagram inválido (ex.: https://www.instagram.com/perfil/).").optional(),
});

export async function updateOrganization(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const actor = await authorizeAction("settings.manage");
  if (!actor.organizationId) return { ok: false, message: "Conta sem organização vinculada." };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.path[0] === "instagramUrl" ? parsed.error.issues[0].message : "Informe um nome entre 2 e 80 caracteres." };
  const instagramUrl = parsed.data.instagramUrl === undefined ? undefined : parsed.data.instagramUrl || null;

  return getDb().transaction(async (tx) => {
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, actor.organizationId!)).for("update");
    if (!org) return { ok: false, message: "Organização não encontrada." };
    if (org.name === parsed.data.name && (instagramUrl === undefined || instagramUrl === org.instagramUrl)) return { ok: true, message: "Nenhuma alteração." };
    await tx.update(organizations).set({ name: parsed.data.name, ...(instagramUrl !== undefined ? { instagramUrl } : {}) }).where(eq(organizations.id, org.id));
    await recordAudit(tx, {
      organizationId: org.id,
      actorUserId: actor.id,
      action: "organization.updated",
      entityType: "organization",
      entityId: org.id,
      before: { name: org.name, instagramUrl: org.instagramUrl },
      after: { name: parsed.data.name, instagramUrl },
    });
    revalidatePath("/admin/configuracoes");
    revalidatePath("/");
    return { ok: true, message: "Configurações salvas." };
  });
}
