// Row type aliases shared across the dialog files below, and imported from
// elsewhere in the app (e.g. map-entity-layers.tsx imports PoiRow from here).

import type { RouterOutputs } from '@/lib/trpc'

export type OperationRow = NonNullable<RouterOutputs['operation']['get']>
export type TeamRow = RouterOutputs['team']['list'][number]
export type AssetRow = RouterOutputs['asset']['list'][number]
export type MemberRow = RouterOutputs['operationMember']['list'][number]
export type PoiRow = RouterOutputs['poi']['list'][number]
export type InvitationRow = RouterOutputs['operationInvitation']['list'][number]
export type JoinLinkRow = RouterOutputs['operationJoinLink']['list'][number]
export type PublicLinkRow = RouterOutputs['operationPublicLink']['list'][number]
export type ParticipatingOrganizationRow = RouterOutputs['operation']['organizations'][number]
export type AssetTypeRow = RouterOutputs['assetType']['list'][number]
export type PoiTypeRow = RouterOutputs['poiType']['list'][number]
