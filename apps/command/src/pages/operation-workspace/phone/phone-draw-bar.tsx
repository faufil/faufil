import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

/** « Annuler / Terminer » above the panel. An Objet's point has no « Terminer ». */
export function PhoneDrawBar({
	bottomInset,
	hint,
	canFinish,
	onCancel,
	onFinish,
}: {
	bottomInset: number
	hint: string
	canFinish: boolean
	onCancel: () => void
	onFinish?: () => void
}) {
	const { t } = useTranslation()
	return (
		<div
			data-testid="phone-draw-bar"
			className="absolute inset-x-3 z-10 flex items-center gap-2 rounded-xl bg-popover p-2 text-popover-foreground shadow-lg ring-1 ring-foreground/10"
			style={{ bottom: bottomInset + 12 }}
		>
			<p className="min-w-0 flex-1 px-1 text-sm text-muted-foreground">{t(hint)}</p>
			<Button variant="outline" className="h-11 px-4 text-base" onClick={onCancel}>
				{t('common.cancel')}
			</Button>
			{onFinish && (
				<Button className="h-11 px-4 text-base" disabled={!canFinish} onClick={onFinish}>
					{t('workspace.phone.poi.finish')}
				</Button>
			)}
		</div>
	)
}
