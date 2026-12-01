ALTER TABLE "directory_affirmations" ALTER COLUMN "full_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "directory_affirmations" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "directory_affirmations" ALTER COLUMN "signed_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "subscribers" ADD COLUMN "opted_in_at" timestamp with time zone;