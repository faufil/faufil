import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { linkedAmount } from './linked-amount'
import type { WireLayerLink } from './use-layer-links'

// A Calque lié in the tree: read-only, with its objects (or size), or its conversion.
export function LinkedState({ link }: { link: WireLayerLink }) {
	const { t, i18n } = useTranslation()
	return (
		<>
			<span className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground">
				<Lock className="size-2.5" />
				{t('workspace.layersPanel.linked.readOnly')}
			</span>
			<span
				className={cn(
					'shrink-0 text-xs tabular-nums',
					link.status === 'failed' ? 'text-destructive' : 'text-muted-foreground',
				)}
			>
				{link.status === 'running'
					? t('workspace.layersPanel.linked.running')
					: link.status === 'failed'
						? t('workspace.layersPanel.linked.failed')
						: linkedAmount(link, i18n.language)}
			</span>
		</>
	)
}
