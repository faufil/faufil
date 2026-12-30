import { useTranslation } from 'react-i18next'

import { useSecondsSinceOverviewRefresh } from '@/lib/use-seconds-since-overview-refresh'

import { AdminPageHeader } from './admin-page-header'
import { AttentionSignalsCard } from './attention-signals-card'
import { InstanceStatsTilesCard } from './instance-stats-tiles-card'
import { OpenOperationsCard } from './open-operations-card'

// The Vue d'ensemble keeps three blocks (mockup 01-main): « À traiter », the four numbers,
// « Opérations ouvertes ». Each Organisation's state is read in Organisations.
export function InstanceOverviewPage() {
	const { t } = useTranslation()
	const seconds = useSecondsSinceOverviewRefresh()
	return (
		<>
			<AdminPageHeader
				title={t('instanceAdmin.nav.overview')}
				action={
					<p className="text-sm text-muted-foreground">
						{t('instanceAdmin.overview.refreshed', { seconds })}
					</p>
				}
			/>
			<div className="flex flex-col gap-6" data-testid="instance-overview-cards">
				<AttentionSignalsCard />
				<InstanceStatsTilesCard />
				<OpenOperationsCard />
			</div>
		</>
	)
}
