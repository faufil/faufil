import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PendingSend } from './messages-optimistic-sends'

const LINK = 'ml-1 font-medium underline underline-offset-2'

export interface PendingMetaProps {
	pending: PendingSend
	onRetry: (localId: string) => void
	onCancel?: (localId: string) => void
}

// Under a send in flight: « Envoi… », announced once, and « Annuler »
// while its files are still going up; « Non envoyé · Réessayer », announced at once, on failure.
export function PendingMeta({ pending, onRetry, onCancel }: PendingMetaProps) {
	const { t } = useTranslation()
	if (pending.status !== 'failed') {
		return (
			<span>
				<output>{t('workspace.messages.sendState.sending')}</output>
				{pending.status === 'uploading' && onCancel ? (
					<button type="button" onClick={() => onCancel(pending.localId)} className={LINK}>
						{t('workspace.messages.sendState.cancel')}
					</button>
				) : null}
			</span>
		)
	}
	return (
		<span role="alert" className="flex items-center gap-1 text-destructive">
			<TriangleAlert className="size-3" aria-hidden />
			{t('workspace.messages.sendState.failed')}
			<button type="button" onClick={() => onRetry(pending.localId)} className={LINK}>
				{t('workspace.messages.sendState.retry')}
			</button>
		</span>
	)
}
