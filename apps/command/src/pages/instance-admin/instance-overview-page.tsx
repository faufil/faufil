import { AttentionSignalsCard } from './attention-signals-card'
import { InstanceStatsTilesCard } from './instance-stats-tiles-card'
import { OrganizationAdoptionCard } from './organization-adoption-card'

// The Vue d'ensemble keeps three blocks (mockup admin-01):
// "À traiter", the four tiles, "Adoption par Organisation". "Retours à traiter",
// "Derniers comptes" and "Activité récente" repeated Journal and Utilisateurs.
export function InstanceOverviewPage() {
	return (
		<div className="flex flex-col gap-6" data-testid="instance-overview-cards">
			<AttentionSignalsCard />
			<InstanceStatsTilesCard />
			<OrganizationAdoptionCard />
		</div>
	)
}
