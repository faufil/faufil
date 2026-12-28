import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import type { AssetRowItemProps } from './asset-row-item'
import { AssignPersonButton } from './assign-person-controls'
import { MoveToTeamButton } from './phone/move-to-team-button'

// Line 1's end while editing: assign, then the bin; none if refused.
export function AssetRowEditActions({ asset, presentation, handlers }: AssetRowItemProps) {
	const { t } = useTranslation()
	if (presentation.editRefused) return null
	return (
		<>
			{handlers.assignPerson && (
				<AssignPersonButton
					handler={handlers.assignPerson}
					assetName={asset.row.name}
					disabled={!presentation.canManage}
				/>
			)}
			<MoveToTeamButton asset={asset} presentation={presentation} handlers={handlers} />
			<Button
				variant="ghost"
				size="icon-xs"
				className="shrink-0 text-muted-foreground"
				aria-label={t('common.delete')}
				onClick={handlers.onDelete}
			>
				<Trash2 />
			</Button>
		</>
	)
}
