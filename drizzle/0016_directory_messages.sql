CREATE TABLE "directory_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"visitor_email_hash" text NOT NULL,
	"ip_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "directory_affirmations" ALTER COLUMN "is_catholic" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "directory_messages" ADD CONSTRAINT "directory_messages_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "directory_messages_created_idx" ON "directory_messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "directory_messages_member_idx" ON "directory_messages" USING btree ("member_id","created_at");--> statement-breakpoint
CREATE INDEX "directory_messages_email_idx" ON "directory_messages" USING btree ("visitor_email_hash","created_at");