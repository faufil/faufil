import type {
	OperationStatus,
	OperationType,
	OrganizationProvisioningInviteStatus,
	OrganizationTier,
} from '@faufil/domain'
import { formatAgeSince } from '@faufil/i18n'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

// The pastilles of the Administration d'instance lists (mockups admin-02 to
// admin-05): one tint per meaning, the same in every table.
export const GREEN = 'border-transparent bg-primary-50 text-primary-700'
export const AMBER = 'border-transparent bg-warning/25 text-foreground'
export const RED = 'border-transparent bg-destructive/10 text-destructive'
export const NEUTRAL = 'border-transparent bg-muted text-foreground'
const OUTLINE = 'border-border text-muted-foreground'

const TIER_CLASS: Record<OrganizationTier, string> = { TRIAL: AMBER, FREE: NEUTRAL, PAID: GREEN }
const STATUS_CLASS: Record<OperationStatus, string> = {
	ACTIVE: GREEN,
	PREPARING: NEUTRAL,
	CLOSED: OUTLINE,
}
const TYPE_CLASS: Record<OperationType, string> = { REAL: RED, TRAINING: AMBER }
const INVITE_CLASS: Record<OrganizationProvisioningInviteStatus, string> = {
	pending: AMBER,
	used: GREEN,
	expired: NEUTRAL,
	revoked: OUTLINE,
}

export function TierBadge({ tier }: { tier: OrganizationTier }) {
	const { t } = useTranslation()
	return (
		<Badge variant="outline" className={TIER_CLASS[tier]}>
			{t(`instanceAdmin.organizations.tier.${tier}`)}
		</Badge>
	)
}

export function OperationStatusBadge({ status }: { status: OperationStatus }) {
	const { t } = useTranslation()
	return (
		<Badge variant="outline" className={STATUS_CLASS[status]}>
			{t(`instanceAdmin.operations.status.${status}`)}
		</Badge>
	)
}

export function OperationTypeBadge({ type }: { type: OperationType }) {
	const { t } = useTranslation()
	return (
		<Badge variant="outline" className={TYPE_CLASS[type]}>
			{t(`instanceAdmin.operations.type.${type}`)}
		</Badge>
	)
}

export function InviteStatusBadge({ status }: { status: OrganizationProvisioningInviteStatus }) {
	const { t } = useTranslation()
	return (
		<Badge variant="outline" className={INVITE_CLASS[status]}>
			{t(`instanceAdmin.orgInvites.status.${status}`)}
		</Badge>
	)
}

type Translate = (key: string, options?: Record<string, unknown>) => string

// « il y a 14 j », or « jamais »: the « Dernière activité » / « Dernière session » cells.
export function formatAgo(
	t: Translate,
	date: Date | string | null,
	neverKey = 'instanceAdmin.organizations.adoption.never',
): string {
	if (!date) return t(neverKey)
	return t('instanceAdmin.organizations.adoption.ago', { age: formatAgeSince(t, new Date(date)) })
}
