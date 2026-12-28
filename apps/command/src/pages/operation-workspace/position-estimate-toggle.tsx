import { useTranslation } from 'react-i18next'

import { HelpHint } from '@/components/ui/help-hint'
import {
	setShowPositionEstimate,
	useShowPositionEstimate,
} from '@/lib/position-estimate-preference'

// The Position estimée box of the map settings popover. The "?" sits beside
// the label, never inside it (HelpHint's own rule).
export function PositionEstimateToggle() {
	const { t } = useTranslation()
	const checked = useShowPositionEstimate()
	return (
		<div className="flex items-center gap-2 text-sm">
			<label className="flex items-center gap-2">
				<input
					type="checkbox"
					data-testid="position-estimate-toggle"
					checked={checked}
					onChange={(event) => setShowPositionEstimate(event.target.checked)}
				/>
				{t('workspace.map.positionEstimate')}
			</label>
			<HelpHint i18nKey="workspace.map.positionEstimateHelp" />
		</div>
	)
}
