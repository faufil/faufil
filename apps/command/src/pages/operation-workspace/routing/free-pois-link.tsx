import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { OperationTabLink } from '../operation-tab-link'

// « Voir les N POI libres » of the Routage panel: a link to the POI tab (Cmd + clic
// opens it in a new browser tab). Text-sized on the desktop, a tall touch target on a phone.
export function FreePoisLink({
	operationId,
	count,
	phone = false,
}: {
	operationId: string
	count: number
	phone?: boolean
}) {
	const { t } = useTranslation()
	const label = t('workspace.routing.freePois', { count })
	if (!phone) {
		return (
			<OperationTabLink
				operationId={operationId}
				tab="poi"
				className="text-primary hover:underline"
			>
				{label}
			</OperationTabLink>
		)
	}
	return (
		<Button variant="link" className="h-11 text-base" asChild>
			<OperationTabLink operationId={operationId} tab="poi">
				{label}
			</OperationTabLink>
		</Button>
	)
}
