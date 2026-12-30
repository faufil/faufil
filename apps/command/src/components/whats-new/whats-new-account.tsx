import { Megaphone } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DropdownMenuItem } from '@/components/ui/dropdown-menu'

import { useWhatsNew } from './whats-new-context'

// Imported as `* as WhatsNew` by the account menu.

/** The account button, where focus lands when the panel's opener is gone. */
export function useTriggerRef() {
	return useWhatsNew()?.accountMenuTriggerRef
}

/** The avatar, with a dot while the latest note is new. */
export function AvatarDot({ children }: { children: ReactNode }) {
	const whatsNew = useWhatsNew()
	return (
		<span className="relative shrink-0">
			{children}
			{whatsNew?.unseen && (
				<span
					data-testid="whats-new-dot"
					className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card bg-primary"
				/>
			)}
		</span>
	)
}

/** The account menu's way back to the panel, once the card is gone. */
export function MenuItem() {
	const { t } = useTranslation()
	const whatsNew = useWhatsNew()
	if (!whatsNew) return null
	return (
		<DropdownMenuItem onSelect={() => whatsNew.openPanel(null)}>
			<Megaphone />
			{t('whatsNew.title')}
		</DropdownMenuItem>
	)
}
