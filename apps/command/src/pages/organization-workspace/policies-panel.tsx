import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import { HelpHint } from '@/components/ui/help-hint'
import type { RouterOutputs } from '@/lib/trpc'
import { OrganizationDangerZone, SettingsPageHead } from './organization-settings-parts'
import { PositionEstimatePolicyCard } from './position-estimate-policy-card'
import { RetentionPolicyRow } from './retention-policy-row'

type OrganizationRow = NonNullable<RouterOutputs['organization']['get']>

function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="flex items-center gap-1.5 text-base font-semibold">
				{title}
				{help && <HelpHint i18nKey={help} />}
			</h2>
			{children}
		</section>
	)
}

// « Réglages » (docs/design-refs/2280-parametrage, 08): Historique, Position estimée,
// Supprimer, in place of « Sécurité et données » and « Avancé ». Every member sees the values;
// only an Admin changes them or deletes the Organization. The Verrou
// applicatif card (AppLockCard) stays hidden until the App Terrain applies the setting.
export function PoliciesPanel({ organization }: { organization: OrganizationRow }) {
	const { t } = useTranslation()
	const isAdmin = organization.myRole === 'ADMIN'

	return (
		<div className="flex max-w-3xl flex-col gap-6">
			<SettingsPageHead
				title={t('organizationWorkspace.nav.settings')}
				subtitle={t('organizationWorkspace.settingsPage.subtitle')}
			/>
			<Section title={t('organizationWorkspace.settingsPage.history')}>
				<Card className="py-0">
					<CardContent className="px-0">
						<RetentionPolicyRow organization={organization} />
					</CardContent>
				</Card>
			</Section>
			<Section
				title={t('organizations.positionEstimate.title')}
				help="organizations.positionEstimate.help"
			>
				<PositionEstimatePolicyCard organizationId={organization.id} canEdit={isAdmin} />
			</Section>
			{isAdmin && (
				<Section title={t('organizationWorkspace.settingsPage.delete')}>
					<OrganizationDangerZone id={organization.id} name={organization.name} />
				</Section>
			)}
		</div>
	)
}
