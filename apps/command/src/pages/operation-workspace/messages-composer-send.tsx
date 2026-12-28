import { Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// The composer's send button: an icon, « À tous » on the Opération-wide fil once there is
// something to send, or the caller's own text (« Envoyer à 3 moyens »).
export function ComposerSendButton({
	hasText,
	toAll,
	sendText,
	isSending,
	onSend,
}: {
	hasText: boolean
	toAll: boolean
	sendText?: string
	isSending: boolean
	onSend: () => void
}) {
	const { t } = useTranslation()
	const text = sendText ?? (toAll ? t('workspace.messages.sendToAll') : null)
	const label = sendText ?? t(`workspace.messages.${toAll ? 'sendToAllLabel' : 'send'}`)
	return (
		<Button
			size="sm"
			variant={hasText ? 'default' : 'secondary'}
			disabled={isSending || !hasText}
			onClick={onSend}
			aria-label={label}
			className={cn('h-8 shrink-0', text ? 'px-3' : 'w-8 px-0')}
		>
			<Send className="size-4" aria-hidden />
			{text}
		</Button>
	)
}
