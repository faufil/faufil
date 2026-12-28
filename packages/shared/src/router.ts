// Routeur racine : chaque domaine y ajoute son sous-routeur.
//
// apps/api importe `appRouter` (implémentation) ; apps/command et apps/field
// n'importent jamais que le type `AppRouter` ci-dessous, jamais `appRouter` lui-même —
// ça garantit qu'aucun code serveur ne fuite dans les bundles clients.

import type { inferRouterOutputs } from '@trpc/server'

import { accountRouter } from './routers/account'
import { alertRouter } from './routers/alert'
import { applicationRouter } from './routers/application'
import { assetRouter } from './routers/asset'
import { assetCopyRouter } from './routers/asset-copy'
import { assetSheetRouter } from './routers/asset-sheet-now'
import { assetStatusRouter } from './routers/asset-status'
import { assetStatusTemplateRouter } from './routers/asset-status-template'
import { assetTypeRouter } from './routers/asset-type'
import { assetTypeTemplateRouter } from './routers/asset-type-template'
import { assignmentRouter } from './routers/assignment'
import { deviceRouter } from './routers/device'
import { deviceDebugLogRouter } from './routers/device-debug-log'
import { distributionRouter } from './routers/distribution'
import { feedbackRouter } from './routers/feedback'
import { fieldRouter } from './routers/field'
import { geocodeRouter } from './routers/geocode'
import { importBatchRouter } from './routers/import-batch'
import { instanceAdminRouter } from './routers/instance-admin'
import { instanceAgentRouter } from './routers/instance-agent'
import { instanceApiKeyRouter } from './routers/instance-api-key'
import { instanceApplicationRouter } from './routers/instance-application'
import { instanceServerMetricsRouter } from './routers/instance-server-metrics'
import { layerRouter } from './routers/layer'
import { layerImageRouter } from './routers/layer-image'
import { layerLinkRouter } from './routers/layer-link'
import { logEntryRouter } from './routers/log-entry'
import { mapLayerRouter } from './routers/map-layer'
import { mapLayerTemplateRouter } from './routers/map-layer-template'
import { mapMeasureRouter } from './routers/map-measure'
import { meshtasticChannelRouter } from './routers/meshtastic-channel'
import { messageRouter } from './routers/message'
import { notificationRouter } from './routers/notification'
import { operationWithAlertRespondersRouter } from './routers/operation-alert-responders'
import { operationInvitationRouter } from './routers/operation-invitation'
import { operationJoinLinkRouter } from './routers/operation-join-link'
import { operationMemberRouter } from './routers/operation-member'
import { operationPublicLinkRouter } from './routers/operation-public-link'
import { organizationRouter } from './routers/organization'
import { organizationAgentRouter } from './routers/organization-agent'
import { organizationInvitationRouter } from './routers/organization-invitation'
import { organizationMemberRouter } from './routers/organization-member'
import { organizationPolicyRouter } from './routers/organization-policy'
import { organizationProvisioningInviteRouter } from './routers/organization-provisioning-invite'
import { organizationTrackerRouter } from './routers/organization-tracker'
import { phoneMeasureRouter } from './routers/phone-measure'
import { phoneReplayRouter } from './routers/phone-replay'
import { poiRouter } from './routers/poi'
import { poiAssignmentRouter } from './routers/poi-assignment'
import { poiTypeRouter } from './routers/poi-type'
import { poiTypeTemplateRouter } from './routers/poi-type-template'
import { positionRouter } from './routers/position'
import { positionAverageSpeedRouter } from './routers/position-average-speed'
import { positionEstimateMinutesRouter } from './routers/position-estimate-policy'
import { realtimeRouter } from './routers/realtime'
import { replayRouter } from './routers/replay'
import { routingRouter } from './routers/routing'
import { routingReachableAreaRouter } from './routers/routing-reachable-area'
import { sessionRouter } from './routers/session'
import { setupRouter } from './routers/setup'
import { smsRouter } from './routers/sms'
import { soloOutingRouter } from './routers/solo-outing'
import { teamRouter } from './routers/team'
import { tourRouter } from './routers/tour'
import { trackerRouter } from './routers/tracker'
import { trainingRouter } from './routers/training'
import { typeTemplateCopyRouter } from './routers/type-template-copy'
import { zoneRouter } from './routers/zone'
import { zoneTypeRouter } from './routers/zone-type'
import { zoneTypeTemplateRouter } from './routers/zone-type-template'
import { mergeRouters, router } from './trpc'

export const appRouter = router({
	organization: mergeRouters(organizationRouter, organizationPolicyRouter),
	organizationMember: organizationMemberRouter,
	organizationAgent: organizationAgentRouter,
	organizationTracker: organizationTrackerRouter,
	layer: mergeRouters(layerRouter, layerImageRouter),
	tour: tourRouter,
	distribution: distributionRouter,
	layerLink: layerLinkRouter,
	mapLayer: mapLayerRouter,
	mapLayerTemplate: mapLayerTemplateRouter,
	meshtasticChannel: meshtasticChannelRouter,
	organizationInvitation: organizationInvitationRouter,
	organizationProvisioningInvite: organizationProvisioningInviteRouter,
	instanceApiKey: instanceApiKeyRouter,
	instanceAgent: instanceAgentRouter,
	instanceApplication: instanceApplicationRouter,
	operation: operationWithAlertRespondersRouter,
	operationMember: operationMemberRouter,
	operationInvitation: operationInvitationRouter,
	operationJoinLink: operationJoinLinkRouter,
	operationPublicLink: operationPublicLinkRouter,
	team: teamRouter,
	asset: assetRouter,
	assetCopy: assetCopyRouter,
	assetSheet: assetSheetRouter,
	assetStatus: assetStatusRouter,
	assetStatusTemplate: assetStatusTemplateRouter,
	assetTypeTemplate: assetTypeTemplateRouter,
	assetType: assetTypeRouter,
	assignment: assignmentRouter,
	position: mergeRouters(positionRouter, positionAverageSpeedRouter, positionEstimateMinutesRouter),
	tracker: trackerRouter,
	realtime: realtimeRouter,
	replay: replayRouter,
	phoneReplay: phoneReplayRouter,
	phoneMeasure: phoneMeasureRouter,
	mapMeasure: mapMeasureRouter,
	poi: poiRouter,
	poiAssignment: poiAssignmentRouter,
	poiTypeTemplate: poiTypeTemplateRouter,
	poiType: poiTypeRouter,
	routing: mergeRouters(routingRouter, routingReachableAreaRouter),
	zoneTypeTemplate: zoneTypeTemplateRouter,
	zoneType: zoneTypeRouter,
	typeTemplateCopy: typeTemplateCopyRouter,
	zone: zoneRouter,
	importBatch: importBatchRouter,
	message: messageRouter,
	logEntry: logEntryRouter,
	instanceAdmin: mergeRouters(instanceAdminRouter, instanceServerMetricsRouter),
	field: fieldRouter,
	geocode: geocodeRouter,
	setup: setupRouter,
	device: deviceRouter,
	deviceDebugLog: deviceDebugLogRouter,
	notification: notificationRouter,
	feedback: feedbackRouter,
	account: accountRouter,
	alert: alertRouter,
	sms: smsRouter,
	soloOuting: soloOutingRouter,
	session: sessionRouter,
	application: applicationRouter,
	training: trainingRouter,
})

export type AppRouter = typeof appRouter

// Client-side query results carry wire-serialized shapes (e.g. Date fields as
// strings) — clients should type state derived from query results against
// this instead of `@faufil/domain`'s Zod-inferred types (which have real `Date`s).
export type RouterOutputs = inferRouterOutputs<AppRouter>
