import type { AssetStatusCode } from '@faufil/domain'
import { MapPinOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { TONE_CLASS } from './secondary-tone-class'
import { useOptionalOperationWorkspace } from './workspace-context'

// « Sans position » on a Moyen's card once the Operation is open: nothing has placed it yet.
// Not during the preparation, where no Moyen can have one, nor for an Indisponible or Hors
// service Moyen, whose line already says « Aucune connexion ».
export function NoPositionMark({
	show,
	status,
}: { show: boolean; status?: AssetStatusCode | null }) {
	const { t } = useTranslation()
	const open = useOptionalOperationWorkspace()?.operation?.status === 'ACTIVE'
	const outOfPlay = status === 'unavailable' || status === 'out_of_service'
	if (!show || !open || outOfPlay) return null
	return (
		<span
			className={`flex shrink-0 items-center gap-0.5 whitespace-nowrap ${TONE_CLASS.warning}`}
			data-testid="moyen-no-position"
		>
			<MapPinOff className="size-3" aria-hidden />
			{t('workspace.moyenLine.noPosition')}
		</span>
	)
}
