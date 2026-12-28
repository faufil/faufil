import { Button } from '@/components/ui/button'

import { OperationTabLink, type OperationTabTarget } from '../operation-tab-link'

// A section's text action: a link when it only changes page (Cmd + clic opens a new
// browser tab), a button otherwise.
export type SheetAction =
	| { label: string; onClick: () => void }
	| { label: string; link: OperationTabTarget }

export function SheetSectionAction({ action }: { action: SheetAction }) {
	if ('link' in action) {
		return (
			<Button variant="link" size="xs" className="h-auto px-0" asChild>
				<OperationTabLink {...action.link}>{action.label}</OperationTabLink>
			</Button>
		)
	}
	return (
		<Button variant="link" size="xs" className="h-auto px-0" onClick={action.onClick}>
			{action.label}
		</Button>
	)
}

// « Rejouer » on a Trajet: a link to the Rejeu at its departure.
export function TripReplayLink({
	operationId,
	at,
	label,
}: {
	operationId: string
	at: Date
	label: string
}) {
	const searchPatch = { asset: undefined, tab: undefined, at: at.getTime() }
	return (
		<SheetSectionAction action={{ label, link: { operationId, tab: 'timeTravel', searchPatch } }} />
	)
}
