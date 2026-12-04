ALTER TYPE "public"."position" ADD VALUE 'FIXO';--> statement-breakpoint
ALTER TYPE "public"."position" ADD VALUE 'ALA';--> statement-breakpoint
ALTER TYPE "public"."position" ADD VALUE 'PIVO';--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "modality" "modality" DEFAULT 'FIELD' NOT NULL;--> statement-breakpoint
UPDATE "teams" t SET "modality" = 'FUTSAL' WHERE EXISTS (SELECT 1 FROM "competition_teams" ct JOIN "competitions" c ON c.id = ct.competition_id WHERE ct.team_id = t.id AND c.modality = 'FUTSAL') AND NOT EXISTS (SELECT 1 FROM "competition_teams" ct JOIN "competitions" c ON c.id = ct.competition_id WHERE ct.team_id = t.id AND c.modality = 'FIELD');
