CREATE TYPE "app"."download_profile" AS ENUM('leader_hr', 'manager', 'transition');--> statement-breakpoint
CREATE TABLE "app"."resource_downloads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text,
	"first_name" text,
	"profile" "app"."download_profile",
	"product_slug" text NOT NULL,
	"product_name" text NOT NULL,
	"newsletter_opt_in" boolean DEFAULT false NOT NULL,
	"contact_ok" boolean DEFAULT false NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL,
	"email_sent" boolean DEFAULT false NOT NULL,
	"source_page" text,
	"anonymized_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "resource_downloads_token_ux" ON "app"."resource_downloads" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "resource_downloads_email_ix" ON "app"."resource_downloads" USING btree ("email");--> statement-breakpoint
CREATE INDEX "resource_downloads_product_ix" ON "app"."resource_downloads" USING btree ("product_slug");--> statement-breakpoint
CREATE INDEX "resource_downloads_created_ix" ON "app"."resource_downloads" USING btree ("created_at");