import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { shouldShowServerPicker, useServerProfile } from '../lib/server-profile'
import { useTRPC } from '../lib/trpc'
import { AccountIdentityButton } from './AccountIdentityButton'
import { InfoRow } from './InfoRow'
import { LanguagePicker } from './LanguagePicker'
import { Divider, TitledCard } from './TitledCard'

interface Props {
	operationId: string
	// The "Compte" card's identity row (avatar/name/email), opt-in:
	// ProfileScreen supplies it (it's the one place the maquette wants it,
	// replacing its old standalone centered header); AssetScreen's empty-state
	// rendering of this same card omits it and stays exactly as before.
	identity?: { name: string; email: string; imageUrl: string | null }
}

// Extracted from ProfileScreen so the caller's Organization/role/server
// stay visible even without an Asset assignment (AssetScreen's empty state):
// none of this depends on an active Assignment in the first place, only on the
// Operation the caller is already in. React Query dedupes both queries by
// queryKey, so rendering this alongside ProfileScreen's own copy costs no
// extra request in the common case of visiting both tabs the same session.
export function AccountInfoCard({ operationId, identity }: Props) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: memberships } = useQuery(trpc.operationMember.listMine.queryOptions())
	const membership = memberships?.find((item) => item.operation.id === operationId)
	const owningOrganizationId = membership?.operation.owningOrganizationId
	const { data: organization } = useQuery(
		trpc.organization.get.queryOptions(
			{ id: owningOrganizationId ?? '' },
			{ enabled: !!owningOrganizationId },
		),
	)
	// real-time reflects whichever server this session is actually
	// talking to (not a static/build-time value), so switching server from the
	// login screen shows up here too, next launch.
	const { profile, offgridAddress } = useServerProfile()
	const profileLabel =
		profile.id === 'offgrid'
			? t('auth.serverOffgridLabel')
			: profile.id === 'custom'
				? t('auth.serverCustomLabel')
				: profile.label
	const serverValue =
		profile.id === 'offgrid'
			? `${profileLabel} · ${offgridAddress}`
			: profile.id === 'custom'
				? `${profileLabel} · ${profile.apiUrl}`
				: profileLabel
	// The "Serveur" row only teaches something once there's an actual server
	// choice in play (same predicate as LoginScreen's pill, see its own comment) — on
	// the common default-Production device it would just be infrastructure vocabulary
	// with no object (Story 12).
	const showServerRow = shouldShowServerPicker(profile.id)

	return (
		<TitledCard title={t('field.profile.accountSectionTitle')}>
			{identity ? (
				<>
					<AccountIdentityButton
						name={identity.name}
						email={identity.email}
						imageUrl={identity.imageUrl}
					/>
					<Divider />
				</>
			) : null}
			<InfoRow label={t('field.profile.organization')} value={organization?.name ?? '—'} />
			<Divider />
			<InfoRow
				label={t('field.profile.operationRole')}
				value={membership ? t(`operationMembers.role.${membership.role}`) : '—'}
			/>
			{showServerRow ? (
				<>
					<Divider />
					<InfoRow label={t('field.profile.server')} value={serverValue} />
				</>
			) : null}
			<Divider />
			<InfoRow label={t('field.language.label')}>
				<LanguagePicker />
			</InfoRow>
		</TitledCard>
	)
}
