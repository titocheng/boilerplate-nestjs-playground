CREATE TYPE "public"."auth_activity_event" AS ENUM('LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'LOGOUT_ALL', 'REGISTER', 'MFA_CHALLENGE', 'MFA_SUCCESS', 'MFA_FAILURE', 'PASSWORD_RESET_REQUEST', 'PASSWORD_RESET_COMPLETE', 'EMAIL_VERIFY', 'TOKEN_REFRESH');--> statement-breakpoint
CREATE TYPE "public"."auth_activity_status" AS ENUM('success', 'failure', 'blocked');--> statement-breakpoint
CREATE TABLE "auth_activity_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"username" varchar(255),
	"event_type" "auth_activity_event" NOT NULL,
	"login_type" varchar(50),
	"status" "auth_activity_status" NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"ip_address" varchar(45),
	"user_agent" text,
	"location" varchar(255),
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "page_activity_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"method" varchar(10) NOT NULL,
	"path" varchar(2048) NOT NULL,
	"route_name" varchar(255),
	"status_code" integer NOT NULL,
	"response_time" integer,
	"ip_address" varchar(45),
	"user_agent" text,
	"location" varchar(255),
	"referrer" varchar(2048),
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_activity_logs" ADD CONSTRAINT "auth_activity_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_activity_logs" ADD CONSTRAINT "page_activity_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_activity_logs_user_id_created_at_idx" ON "auth_activity_logs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "auth_activity_logs_event_type_created_at_idx" ON "auth_activity_logs" USING btree ("event_type","created_at");--> statement-breakpoint
CREATE INDEX "auth_activity_logs_ip_address_created_at_idx" ON "auth_activity_logs" USING btree ("ip_address","created_at");--> statement-breakpoint
CREATE INDEX "auth_activity_logs_status_created_at_idx" ON "auth_activity_logs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "page_activity_logs_path_created_at_idx" ON "page_activity_logs" USING btree ("path","created_at");--> statement-breakpoint
CREATE INDEX "page_activity_logs_user_id_created_at_idx" ON "page_activity_logs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "page_activity_logs_created_at_idx" ON "page_activity_logs" USING btree ("created_at");