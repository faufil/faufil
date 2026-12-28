import { XIcon } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

// The two close buttons a Dialog can show, labelled from the locale files.

/** The cross in the top-right corner of `DialogContent`. */
export function DialogCornerClose() {
	const { t } = useTranslation()
	return (
		<DialogPrimitive.Close data-slot="dialog-close" asChild>
			<Button variant="ghost" className="absolute top-2 right-2" size="icon-sm">
				<XIcon />
				<span className="sr-only">{t('common.close')}</span>
			</Button>
		</DialogPrimitive.Close>
	)
}

/** The « Fermer » button at the end of `DialogFooter`. */
export function DialogFooterClose() {
	const { t } = useTranslation()
	return (
		<DialogPrimitive.Close asChild>
			<Button variant="outline">{t('common.close')}</Button>
		</DialogPrimitive.Close>
	)
}
