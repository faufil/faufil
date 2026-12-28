import type { FormEventHandler, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

interface EntityFormDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	title: string
	isSubmitting: boolean
	onSubmit: FormEventHandler<HTMLFormElement>
	children: ReactNode
}

export function EntityFormDialog({
	open,
	onOpenChange,
	title,
	isSubmitting,
	onSubmit,
	children,
}: EntityFormDialogProps) {
	const { t } = useTranslation()

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
					{children}
					<Button type="submit" className="sticky bottom-0" disabled={isSubmitting}>
						{t('common.save')}
					</Button>
				</form>
			</DialogContent>
		</Dialog>
	)
}
