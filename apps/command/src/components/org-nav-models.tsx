import { CircleDot, Layers, MapPin, Pentagon, Shapes } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { NavEntry, NavGroup, ROOT } from '@/components/org-nav-entry'
import { useModelCounts } from '@/hooks/use-organization-counts'

export function OrgModelsNavGroup({ organizationId }: { organizationId: string }) {
	const { t } = useTranslation()
	const counts = useModelCounts(organizationId)
	const entry = { organizationId }

	return (
		<NavGroup title={t('organizationWorkspace.groups.models')}>
			<NavEntry
				{...entry}
				to={`${ROOT}/models/asset-types`}
				icon={Shapes}
				label={t('organizationWorkspace.nav.assetTypes')}
				trailing={counts.assetTypes}
			/>
			<NavEntry
				{...entry}
				to={`${ROOT}/models/poi-types`}
				icon={MapPin}
				label={t('organizationWorkspace.nav.poiTypes')}
				trailing={counts.poiTypes}
			/>
			<NavEntry
				{...entry}
				to={`${ROOT}/models/zone-types`}
				icon={Pentagon}
				label={t('organizationWorkspace.nav.zoneTypes')}
				trailing={counts.zoneTypes}
			/>
			<NavEntry
				{...entry}
				to={`${ROOT}/models/statuses`}
				icon={CircleDot}
				label={t('organizationWorkspace.nav.assetStatuses')}
				trailing={counts.assetStatuses}
			/>
			<NavEntry
				{...entry}
				to={`${ROOT}/models/reference-layers`}
				icon={Layers}
				label={t('organizationWorkspace.nav.referenceLayers')}
				trailing={counts.referenceLayers}
			/>
		</NavGroup>
	)
}
