import type { ReactNode } from 'react'

import type { ActivityCatalog } from './activity-selection'
import { AddFromActivityButton } from './add-from-activity-dialog'
import { ModelsPageHead } from './models-page-head'

// Head of the three Types pages of the Modèles: « Ajouter depuis une activité » sits
// beside « Créer un type », both for whoever may change the Modèles.
export function TypesPageHead({
	organizationId,
	title,
	subtitle,
	catalog,
	canManage,
	action,
}: {
	organizationId: string
	title: string
	subtitle: string
	catalog: ActivityCatalog
	canManage: boolean
	action: ReactNode
}) {
	return (
		<ModelsPageHead
			organizationId={organizationId}
			title={title}
			subtitle={subtitle}
			action={
				canManage && (
					<div className="flex flex-wrap gap-2">
						<AddFromActivityButton organizationId={organizationId} catalog={catalog} />
						{action}
					</div>
				)
			}
		/>
	)
}
