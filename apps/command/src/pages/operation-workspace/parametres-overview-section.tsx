import { perimeterSizeKm } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { Bot, Info, Scan, Shapes, Siren, Smartphone, Truck, UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'

import type { AssetRow, InvitationRow, JoinLinkRow, MemberRow, OperationRow } from './dialogs'
import { FIELD_PERMISSIONS, participantsOf } from './parametres-overview'
import { CardGrid, type OverviewCard } from './parametres-overview-cards'
import { pendingSetup } from './parametres-pending'
import { PendingSetupCard } from './parametres-pending-setup'
import { PhoneParametresOverview } from './phone/phone-parametres-overview'

interface OverviewSectionProps {
	operation: OperationRow
	members: MemberRow[]
	currentUserId: string | undefined
	// `undefined` when the caller's role can't list them.
	invitations: InvitationRow[] | undefined
	joinLinks: JoinLinkRow[] | undefined
	assets: AssetRow[]
	teamCount: number
	typeCounts: { assetTypes: number; poiTypes: number; zoneTypes: number }
	// « À régler » is for who can change the settings, on an Operation not closed.
	showPending: boolean
	showFauxMoyens: boolean
}

type T = TFunction

function statusLabel(t: T, language: string, operation: OperationRow): string {
	if (operation.status === 'ACTIVE' && operation.activatedAt) {
		const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(
			new Date(operation.activatedAt),
		)
		return t('workspace.parametres.overview.activeSince', { date })
	}
	return t(`operations.status.${operation.status}`)
}

function securityCard(t: T, operation: OperationRow): OverviewCard {
	return {
		section: 'securite',
		title: t('workspace.parametres.tabs.securite'),
		icon: Siren,
		tone: 'danger',
		lines: [
			t(`workspace.parametres.overview.${operation.sosEnabled ? 'sosOn' : 'sosOff'}`),
			operation.soloOutingEnabled
				? t('workspace.parametres.overview.soloOn', {
						count: operation.soloCheckInIntervalMinutes,
					})
				: t('workspace.parametres.overview.soloOff'),
		],
	}
}

function zoneCard(t: T, language: string, operation: OperationRow): OverviewCard {
	const { perimeter } = operation
	const km = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
	const size = perimeter && perimeterSizeKm(perimeter)
	return {
		section: 'zone',
		title: t('workspace.parametres.tabs.zone'),
		icon: Scan,
		tone: perimeter ? 'primary' : 'warning',
		warning: perimeter ? undefined : t('workspace.parametres.overview.zoneMissing'),
		lines: [
			size
				? t('workspace.parametres.overview.zoneSize', {
						width: km.format(size.width),
						height: km.format(size.height),
					})
				: t('workspace.parametres.overview.noOfflineMap'),
		],
	}
}

function fauxMoyensCard(
	t: T,
	operation: OperationRow,
	fakes: readonly unknown[] | undefined,
): OverviewCard {
	const key = operation.status === 'ACTIVE' ? 'movingFakeAssets' : 'fakeAssets'
	return {
		section: 'faux-moyens',
		title: t('workspace.parametres.tabs.faux-moyens'),
		icon: Bot,
		tone: 'neutral',
		lines: fakes ? [t(`workspace.parametres.overview.${key}`, { count: fakes.length })] : [],
	}
}

export function OverviewSection({
	operation,
	members,
	currentUserId,
	invitations,
	joinLinks,
	assets,
	teamCount,
	typeCounts,
	showPending,
	showFauxMoyens,
}: OverviewSectionProps) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const compact = useCompactLayout()
	const { data: fakes } = useQuery(
		trpc.tracker.list.queryOptions({ operationId: operation.id }, { enabled: showFauxMoyens }),
	)

	const { data: responders } = useQuery(
		trpc.operation.listAlertResponders.queryOptions(
			{ operationId: operation.id },
			{ enabled: showPending },
		),
	)
	const pending = pendingSetup({
		assets,
		members,
		invitations: invitations ?? [],
		responders,
		currentUserId,
		operation,
	})
	const permitted = FIELD_PERMISSIONS.filter((field) => operation[field]).length
	const withoutTeam = assets.filter((asset) => !asset.teamId).length

	const pendingAccess = [
		invitations &&
			t('workspace.parametres.overview.pendingInvitations', { count: invitations.length }),
		joinLinks && t('workspace.parametres.overview.activeQrCodes', { count: joinLinks.length }),
	].filter(Boolean)

	const cards: OverviewCard[] = [
		{
			section: 'participants',
			title: t('workspace.parametres.tabs.participants'),
			icon: UserPlus,
			tone: 'primary',
			lines: [
				t('workspace.parametres.overview.people', { count: participantsOf(members).length }),
				...(pendingAccess.length > 0 ? [pendingAccess.join(' · ')] : []),
			],
		},
		{
			section: 'moyens',
			title: t('workspace.parametres.tabs.moyens'),
			icon: Truck,
			tone: 'primary',
			lines: [
				`${t('workspace.parametres.overview.assets', { count: assets.length })} ${t('workspace.parametres.overview.inTeams', { count: teamCount })}`,
				t('workspace.parametres.overview.withoutTeam', { count: withoutTeam }),
			],
		},
		{
			section: 'autorisations',
			title: t('workspace.parametres.tabs.autorisations'),
			icon: Smartphone,
			tone: 'primary',
			lines: [
				t('workspace.parametres.overview.permissions', {
					count: permitted,
					total: FIELD_PERMISSIONS.length,
				}),
			],
		},
		securityCard(t, operation),
		zoneCard(t, i18n.language, operation),
		{
			section: 'types-moyens',
			title: t('workspace.parametres.navGroups.types'),
			icon: Shapes,
			tone: 'neutral',
			lines: [
				t('workspace.parametres.overview.assetTypes', { count: typeCounts.assetTypes }),
				`${t('workspace.parametres.overview.poiTypes', { count: typeCounts.poiTypes })} · ${t('workspace.parametres.overview.zoneTypes', { count: typeCounts.zoneTypes })}`,
			],
		},
		{
			section: 'general',
			title: t('workspace.parametres.tabs.general'),
			icon: Info,
			tone: 'neutral',
			lines: [
				statusLabel(t, i18n.language, operation),
				t(operation.type === 'TRAINING' ? 'operations.typeTraining' : 'operations.typeReal'),
			],
		},
	]
	if (showFauxMoyens) cards.push(fauxMoyensCard(t, operation, fakes))

	if (compact) {
		return (
			<PhoneParametresOverview
				operationId={operation.id}
				pending={showPending ? pending : []}
				entries={cards}
			/>
		)
	}
	return (
		<div className="flex max-w-5xl flex-col gap-5">
			{showPending && <PendingSetupCard operationId={operation.id} pending={pending} />}
			<CardGrid operationId={operation.id} cards={cards} />
		</div>
	)
}
