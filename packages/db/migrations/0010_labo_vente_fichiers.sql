CREATE TYPE "app"."licence" AS ENUM('individuelle', 'equipe', 'entreprise');--> statement-breakpoint
CREATE TABLE "app"."download_grants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"stripe_product_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"max_downloads" integer DEFAULT 1 NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "licence" "app"."licence";--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "licensee_name" text;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "licensee_org" text;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "licensee_siren" text;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "edition" text;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "cgv_version" text;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "cgv_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "licence_ack_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "withdrawal_waiver_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "contact_ok" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."orders" ADD COLUMN "promotion_code" text;--> statement-breakpoint
ALTER TABLE "app"."download_grants" ADD CONSTRAINT "download_grants_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "app"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "download_grants_token_ux" ON "app"."download_grants" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "download_grants_order_ix" ON "app"."download_grants" USING btree ("order_id");