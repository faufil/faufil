CREATE TABLE "server_metrics_samples" (
	"id" uuid PRIMARY KEY NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"disks" jsonb,
	"mem_used_bytes" double precision,
	"mem_total_bytes" double precision,
	"swap_used_bytes" double precision,
	"cpu_cores_used" double precision,
	"cpu_cores" double precision,
	"load1" double precision,
	"cpu_iowait_ratio" double precision,
	"net_rx_bytes_per_sec" double precision,
	"net_tx_bytes_per_sec" double precision
);
--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_disks_max" jsonb;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_mem_used_bytes_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_mem_total_bytes" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_swap_used_bytes_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_cpu_cores_used_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_cpu_cores_used_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_cpu_cores" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_load1_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_load1_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_cpu_iowait_ratio_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_cpu_iowait_ratio_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_net_rx_bytes_per_sec_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_net_rx_bytes_per_sec_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_net_tx_bytes_per_sec_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "server_net_tx_bytes_per_sec_max" double precision;--> statement-breakpoint
CREATE INDEX "server_metrics_samples_captured_at_idx" ON "server_metrics_samples" USING btree ("captured_at");