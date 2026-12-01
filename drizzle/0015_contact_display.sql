ALTER TABLE "members" ADD COLUMN "contact_display" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_contact_display_check" CHECK ("members"."contact_display" in ('phone', 'email', 'both', 'none'));--> statement-breakpoint
UPDATE "members" SET "contact_display" = CASE WHEN "show_contact" THEN 'both' ELSE 'none' END;