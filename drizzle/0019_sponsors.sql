CREATE TABLE "sponsor_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"donation_id" uuid,
	"previous_until" date,
	"new_until" date,
	"note" text DEFAULT '' NOT NULL,
	"by_user" uuid,
	"by_name" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "donations" ADD COLUMN "member_id" uuid;--> statement-breakpoint
ALTER TABLE "donations" ADD COLUMN "is_sponsorship" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "donations" ADD COLUMN "period" text;--> statement-breakpoint
ALTER TABLE "donations" ADD COLUMN "received_by" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "business_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "sponsor_until" date;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "sponsor_grace_until" date;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "logo_key" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "logo_status" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "logo_approved_key" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "logo_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "logo_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sponsor_changes" ADD CONSTRAINT "sponsor_changes_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsor_changes" ADD CONSTRAINT "sponsor_changes_donation_id_donations_id_fk" FOREIGN KEY ("donation_id") REFERENCES "public"."donations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsor_changes" ADD CONSTRAINT "sponsor_changes_by_user_app_users_id_fk" FOREIGN KEY ("by_user") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sponsor_changes_member_idx" ON "sponsor_changes" USING btree ("member_id","created_at");--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "donations_member_idx" ON "donations" USING btree ("member_id");--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_period_check" CHECK ("donations"."period" is null or "donations"."period" in ('month', 'year'));--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_logo_status_check" CHECK ("members"."logo_status" in ('none', 'pending', 'approved', 'rejected'));