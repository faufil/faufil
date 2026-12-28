-- #2310: the history's two foreign keys lose ON DELETE CASCADE. The cascade's query
-- switches to a generic plan (`WHERE $1 = asset_id`) after five runs on a connection,
-- and TimescaleDB then decompresses every compressed batch of the table, which failed
-- operation.delete in production (tuple decompression limit exceeded). The application
-- deletes the rows first, by asset_id (deleteAssetPositionHistory in @navis/db).
-- Adding a foreign key to a hypertable with compressed chunks works on 2.28.3; the
-- check reads every row once, nothing is decompressed in place.
ALTER TABLE "asset_position_history" DROP CONSTRAINT "asset_position_history_asset_id_assets_id_fk";
--> statement-breakpoint
ALTER TABLE "asset_position_history" DROP CONSTRAINT "asset_position_history_operation_id_operations_id_fk";
--> statement-breakpoint
ALTER TABLE "asset_position_history" ADD CONSTRAINT "asset_position_history_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_position_history" ADD CONSTRAINT "asset_position_history_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE no action ON UPDATE no action;