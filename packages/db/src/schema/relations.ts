// Every `relations()` block, gathered here as pure cross-table wiring — see
// `schema.ts` for the barrel this is re-exported through.

import { relations } from 'drizzle-orm'

import { users } from '../auth-schema'
import {
	assetStatusDefinitions,
	assetStatusTemplates,
	assetTypeTemplates,
	assetTypes,
	assets,
	assignments,
} from './asset'
import { logEntries, messageReads, messages } from './comms'
import {
	poiAssignmentRoutes,
	poiAssignments,
	poiTypeTemplates,
	poiTypes,
	pointsOfInterest,
	zoneStatusChanges,
	zoneTypeTemplates,
	zoneTypes,
	zones,
} from './geo'
import { importBatches } from './import-batch'
import {
	operationInvitations,
	operationJoinLinks,
	operationMembers,
	operationOrganizations,
	operations,
	organizationInvitations,
	organizations,
	teams,
} from './organization'
import {
	assetPositionHistory,
	assetPositions,
	operationMeshtasticChannels,
	organizationTrackers,
	positions,
} from './position'

export const organizationsRelations = relations(organizations, ({ many }) => ({
	operations: many(operations),
	teams: many(teams),
	assets: many(assets),
	assetTypeTemplates: many(assetTypeTemplates),
	assetStatusTemplates: many(assetStatusTemplates),
	poiTypeTemplates: many(poiTypeTemplates),
	zoneTypeTemplates: many(zoneTypeTemplates),
	invitations: many(organizationInvitations),
	organizationTrackers: many(organizationTrackers),
}))

// The registry belongs to an Organization. (The per-Operation binding
// rows point here via `trackers.organization_tracker_id`; `trackers` has no relations
// block of its own, so the inverse is left implicit, consistent with the socle.)
export const organizationTrackersRelations = relations(organizationTrackers, ({ one }) => ({
	organization: one(organizations, {
		fields: [organizationTrackers.organizationId],
		references: [organizations.id],
	}),
}))

export const operationMeshtasticChannelsRelations = relations(
	operationMeshtasticChannels,
	({ one }) => ({
		operation: one(operations, {
			fields: [operationMeshtasticChannels.operationId],
			references: [operations.id],
		}),
	}),
)

export const assetTypeTemplatesRelations = relations(assetTypeTemplates, ({ one }) => ({
	organization: one(organizations, {
		fields: [assetTypeTemplates.organizationId],
		references: [organizations.id],
	}),
}))

export const assetStatusTemplatesRelations = relations(assetStatusTemplates, ({ one }) => ({
	organization: one(organizations, {
		fields: [assetStatusTemplates.organizationId],
		references: [organizations.id],
	}),
}))

export const poiTypeTemplatesRelations = relations(poiTypeTemplates, ({ one }) => ({
	organization: one(organizations, {
		fields: [poiTypeTemplates.organizationId],
		references: [organizations.id],
	}),
}))

export const zoneTypeTemplatesRelations = relations(zoneTypeTemplates, ({ one }) => ({
	organization: one(organizations, {
		fields: [zoneTypeTemplates.organizationId],
		references: [organizations.id],
	}),
}))

export const operationsRelations = relations(operations, ({ one, many }) => ({
	owningOrganization: one(organizations, {
		fields: [operations.owningOrganizationId],
		references: [organizations.id],
	}),
	participatingOrganizations: many(operationOrganizations),
	members: many(operationMembers),
	teams: many(teams),
	assets: many(assets),
	assetStatusDefinitions: many(assetStatusDefinitions),
	assetTypes: many(assetTypes),
	poiTypes: many(poiTypes),
	zoneTypes: many(zoneTypes),
	zones: many(zones),
	assignments: many(assignments),
	positions: many(positions),
	assetPositions: many(assetPositions),
}))

export const operationOrganizationsRelations = relations(operationOrganizations, ({ one }) => ({
	operation: one(operations, {
		fields: [operationOrganizations.operationId],
		references: [operations.id],
	}),
	organization: one(organizations, {
		fields: [operationOrganizations.organizationId],
		references: [organizations.id],
	}),
}))

export const operationMembersRelations = relations(operationMembers, ({ one }) => ({
	operation: one(operations, {
		fields: [operationMembers.operationId],
		references: [operations.id],
	}),
	user: one(users, {
		fields: [operationMembers.userId],
		references: [users.id],
	}),
	organization: one(organizations, {
		fields: [operationMembers.organizationId],
		references: [organizations.id],
	}),
}))

export const operationInvitationsRelations = relations(operationInvitations, ({ one }) => ({
	operation: one(operations, {
		fields: [operationInvitations.operationId],
		references: [operations.id],
	}),
	organization: one(organizations, {
		fields: [operationInvitations.organizationId],
		references: [organizations.id],
	}),
	invitedByUser: one(users, {
		fields: [operationInvitations.invitedBy],
		references: [users.id],
	}),
}))

export const operationJoinLinksRelations = relations(operationJoinLinks, ({ one }) => ({
	operation: one(operations, {
		fields: [operationJoinLinks.operationId],
		references: [operations.id],
	}),
	organization: one(organizations, {
		fields: [operationJoinLinks.organizationId],
		references: [organizations.id],
	}),
	createdByUser: one(users, {
		fields: [operationJoinLinks.createdBy],
		references: [users.id],
	}),
}))

export const organizationInvitationsRelations = relations(organizationInvitations, ({ one }) => ({
	organization: one(organizations, {
		fields: [organizationInvitations.organizationId],
		references: [organizations.id],
	}),
	invitedByUser: one(users, {
		fields: [organizationInvitations.invitedBy],
		references: [users.id],
	}),
}))

export const teamsRelations = relations(teams, ({ one, many }) => ({
	operation: one(operations, {
		fields: [teams.operationId],
		references: [operations.id],
	}),
	organization: one(organizations, {
		fields: [teams.organizationId],
		references: [organizations.id],
	}),
	assets: many(assets),
}))

export const assetStatusDefinitionsRelations = relations(assetStatusDefinitions, ({ one }) => ({
	operation: one(operations, {
		fields: [assetStatusDefinitions.operationId],
		references: [operations.id],
	}),
}))

export const assetTypesRelations = relations(assetTypes, ({ one, many }) => ({
	operation: one(operations, {
		fields: [assetTypes.operationId],
		references: [operations.id],
	}),
	assets: many(assets),
}))

export const assetsRelations = relations(assets, ({ one, many }) => ({
	organization: one(organizations, {
		fields: [assets.organizationId],
		references: [organizations.id],
	}),
	operation: one(operations, {
		fields: [assets.operationId],
		references: [operations.id],
	}),
	team: one(teams, {
		fields: [assets.teamId],
		references: [teams.id],
	}),
	status: one(assetStatusDefinitions, {
		fields: [assets.statusId],
		references: [assetStatusDefinitions.id],
	}),
	assetType: one(assetTypes, {
		fields: [assets.assetTypeId],
		references: [assetTypes.id],
	}),
	assignments: many(assignments),
	poiAssignments: many(poiAssignments, { relationName: 'poiAssignmentAsset' }),
	targetOfPoiAssignments: many(poiAssignments, { relationName: 'poiAssignmentTargetAsset' }),
	positions: many(positions),
	assetPosition: one(assetPositions, {
		fields: [assets.id],
		references: [assetPositions.assetId],
	}),
}))

export const assignmentsRelations = relations(assignments, ({ one }) => ({
	operation: one(operations, {
		fields: [assignments.operationId],
		references: [operations.id],
	}),
	user: one(users, {
		fields: [assignments.userId],
		references: [users.id],
	}),
	asset: one(assets, {
		fields: [assignments.assetId],
		references: [assets.id],
	}),
}))

export const positionsRelations = relations(positions, ({ one }) => ({
	operation: one(operations, {
		fields: [positions.operationId],
		references: [operations.id],
	}),
	user: one(users, {
		fields: [positions.userId],
		references: [users.id],
	}),
	asset: one(assets, {
		fields: [positions.assetId],
		references: [assets.id],
	}),
}))

export const assetPositionsRelations = relations(assetPositions, ({ one }) => ({
	asset: one(assets, {
		fields: [assetPositions.assetId],
		references: [assets.id],
	}),
	operation: one(operations, {
		fields: [assetPositions.operationId],
		references: [operations.id],
	}),
}))

export const assetPositionHistoryRelations = relations(assetPositionHistory, ({ one }) => ({
	asset: one(assets, {
		fields: [assetPositionHistory.assetId],
		references: [assets.id],
	}),
	operation: one(operations, {
		fields: [assetPositionHistory.operationId],
		references: [operations.id],
	}),
}))

export const poiTypesRelations = relations(poiTypes, ({ one, many }) => ({
	operation: one(operations, {
		fields: [poiTypes.operationId],
		references: [operations.id],
	}),
	pointsOfInterest: many(pointsOfInterest),
}))

export const zoneTypesRelations = relations(zoneTypes, ({ one, many }) => ({
	operation: one(operations, {
		fields: [zoneTypes.operationId],
		references: [operations.id],
	}),
	zones: many(zones),
}))

export const zonesRelations = relations(zones, ({ one, many }) => ({
	operation: one(operations, {
		fields: [zones.operationId],
		references: [operations.id],
	}),
	zoneType: one(zoneTypes, {
		fields: [zones.zoneTypeId],
		references: [zoneTypes.id],
	}),
	importBatch: one(importBatches, {
		fields: [zones.importBatchId],
		references: [importBatches.id],
	}),
	statusChanges: many(zoneStatusChanges),
}))

export const zoneStatusChangesRelations = relations(zoneStatusChanges, ({ one }) => ({
	zone: one(zones, {
		fields: [zoneStatusChanges.zoneId],
		references: [zones.id],
	}),
	changedByUser: one(users, {
		fields: [zoneStatusChanges.changedByUserId],
		references: [users.id],
	}),
}))

export const pointsOfInterestRelations = relations(pointsOfInterest, ({ one, many }) => ({
	operation: one(operations, {
		fields: [pointsOfInterest.operationId],
		references: [operations.id],
	}),
	poiType: one(poiTypes, {
		fields: [pointsOfInterest.poiTypeId],
		references: [poiTypes.id],
	}),
	importBatch: one(importBatches, {
		fields: [pointsOfInterest.importBatchId],
		references: [importBatches.id],
	}),
	assignments: many(poiAssignments),
}))

export const importBatchesRelations = relations(importBatches, ({ one, many }) => ({
	operation: one(operations, {
		fields: [importBatches.operationId],
		references: [operations.id],
	}),
	organization: one(organizations, {
		fields: [importBatches.organizationId],
		references: [organizations.id],
	}),
	createdByUser: one(users, {
		fields: [importBatches.createdByUserId],
		references: [users.id],
	}),
	pointsOfInterest: many(pointsOfInterest),
	zones: many(zones),
}))

export const poiAssignmentsRelations = relations(poiAssignments, ({ one, many }) => ({
	operation: one(operations, {
		fields: [poiAssignments.operationId],
		references: [operations.id],
	}),
	poi: one(pointsOfInterest, {
		fields: [poiAssignments.poiId],
		references: [pointsOfInterest.id],
	}),
	asset: one(assets, {
		fields: [poiAssignments.assetId],
		references: [assets.id],
		relationName: 'poiAssignmentAsset',
	}),
	targetAsset: one(assets, {
		fields: [poiAssignments.targetAssetId],
		references: [assets.id],
		relationName: 'poiAssignmentTargetAsset',
	}),
	routes: many(poiAssignmentRoutes),
}))

export const poiAssignmentRoutesRelations = relations(poiAssignmentRoutes, ({ one }) => ({
	poiAssignment: one(poiAssignments, {
		fields: [poiAssignmentRoutes.poiAssignmentId],
		references: [poiAssignments.id],
	}),
}))

export const messagesRelations = relations(messages, ({ one, many }) => ({
	operation: one(operations, {
		fields: [messages.operationId],
		references: [operations.id],
	}),
	targetOrganization: one(organizations, {
		fields: [messages.targetOrganizationId],
		references: [organizations.id],
		relationName: 'messageTargetOrganization',
	}),
	targetTeam: one(teams, {
		fields: [messages.targetTeamId],
		references: [teams.id],
	}),
	targetAsset: one(assets, {
		fields: [messages.targetAssetId],
		references: [assets.id],
		relationName: 'messageTargetAsset',
	}),
	author: one(users, {
		fields: [messages.authorId],
		references: [users.id],
	}),
	authorOrganization: one(organizations, {
		fields: [messages.authorOrganizationId],
		references: [organizations.id],
		relationName: 'messageAuthorOrganization',
	}),
	replyTo: one(messages, {
		fields: [messages.replyToMessageId],
		references: [messages.id],
		relationName: 'messageReply',
	}),
	reads: many(messageReads),
}))

export const messageReadsRelations = relations(messageReads, ({ one }) => ({
	message: one(messages, {
		fields: [messageReads.messageId],
		references: [messages.id],
	}),
	user: one(users, {
		fields: [messageReads.userId],
		references: [users.id],
	}),
}))

export const logEntriesRelations = relations(logEntries, ({ one }) => ({
	operation: one(operations, {
		fields: [logEntries.operationId],
		references: [operations.id],
	}),
	author: one(users, {
		fields: [logEntries.authorId],
		references: [users.id],
	}),
}))
