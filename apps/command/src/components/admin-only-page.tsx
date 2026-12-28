import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

// A page someone may not open, reached by its address: say who it is for, instead of
// « Page introuvable », which reads as a broken link.
export function AdminOnlyPage() {
	const { t } = useTranslation()
	return (
		<div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
			<Lock aria-hidden="true" className="size-8 text-muted-foreground" />
			<div className="space-y-1">
				<p className="text-sm font-medium">{t('common.adminOnlyTitle')}</p>
				<p className="text-xs text-muted-foreground">{t('common.adminOnlyBody')}</p>
			</div>
		</div>
	)
}
