CREATE INDEX "asset_status_definitions_operation_id_idx" ON "asset_status_definitions" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "asset_types_operation_id_idx" ON "asset_types" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "assets_operation_id_idx" ON "assets" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "assignments_operation_id_ended_at_idx" ON "assignments" USING btree ("operation_id","ended_at");--> statement-breakpoint
CREATE INDEX "operation_invitations_operation_id_idx" ON "operation_invitations" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "operation_join_links_operation_id_idx" ON "operation_join_links" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "poi_types_operation_id_idx" ON "poi_types" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "teams_operation_id_idx" ON "teams" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "zone_types_operation_id_idx" ON "zone_types" USING btree ("operation_id");