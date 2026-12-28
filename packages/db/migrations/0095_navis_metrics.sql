ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_requests_per_min_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_requests_per_min_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_errors_5xx_per_min_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_errors_5xx_per_min_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_latency_p95_ms_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_latency_p95_ms_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_event_loop_delay_p99_ms_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_event_loop_delay_p99_ms_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_realtime_connections_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_realtime_connections_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_process_rss_bytes_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_process_rss_bytes_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_db_size_bytes_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_db_size_bytes_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_positions_table_bytes_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_positions_table_bytes_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_db_connections_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_db_connections_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_db_max_connections_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_db_max_connections_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_positions_per_min_avg" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_positions_per_min_max" double precision;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_services_avg" jsonb;--> statement-breakpoint
ALTER TABLE "instance_stats_snapshots" ADD COLUMN "navis_services_max" jsonb;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_requests_per_min" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_errors_5xx_per_min" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_latency_p95_ms" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_event_loop_delay_p99_ms" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_realtime_connections" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_process_rss_bytes" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_db_size_bytes" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_positions_table_bytes" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_db_connections" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_db_max_connections" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_positions_per_min" double precision;--> statement-breakpoint
ALTER TABLE "server_metrics_samples" ADD COLUMN "navis_services" jsonb;