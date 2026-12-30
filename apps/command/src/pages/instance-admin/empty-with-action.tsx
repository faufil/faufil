import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'

// The one row of an empty Agents, Applications or API keys list: a sentence, then the action
// the page header offers too, so the way forward sits where the eye already is.
export function EmptyWithAction({
	text,
	action,
	onAction,
}: {
	text: string
	action: string
	onAction: () => void
}) {
	return (
		<span className="flex flex-wrap items-center gap-3 not-italic">
			{text}
			<Button variant="outline" size="sm" onClick={onAction}>
				<Plus aria-hidden />
				{action}
			</Button>
		</span>
	)
}
