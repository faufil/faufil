import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { AssetScope } from './measure-entries'

// « 3 moyens sélectionnés » and « Tous les moyens », when the selection bar opened the tab.
// `phone`: at a finger's size.
export function BetweenScope({ scope, phone }: { scope: AssetScope | null; phone?: boolean }) {
	const { t } = useTranslation()
	if (!scope) return null
	return (
		<div
			data-testid="map-measure-scope"
			className={cn('flex items-center justify-between gap-2', phone ? 'text-base' : 'text-sm')}
		>
			<span className="font-semibold">
				{t('workspace.equipes.selectionBar', { count: scope.ids.size })}
			</span>
			<button
				type="button"
				data-testid="map-measure-scope-clear"
				onClick={scope.clear}
				className={cn(
					'rounded-md border bg-background px-2.5 py-1 hover:bg-accent',
					phone && 'min-h-11 rounded-xl px-4',
				)}
			>
				{t('workspace.map.measure.towardAll')}
			</button>
		</div>
	)
}
