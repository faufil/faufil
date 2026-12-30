import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { useEscapeToDismiss } from '../use-escape-to-dismiss'

/** The panel rising from the bottom, over the tab's own. A touch above it closes it. */
export function PhoneMapPanel({
	title,
	onClose,
	dim = true,
	children,
}: {
	title: string
	onClose: () => void
	// false: the map above stays as it is, so a change made in the panel can be judged on it.
	dim?: boolean
	children: ReactNode
}) {
	const { t } = useTranslation()
	useEscapeToDismiss(true, onClose)
	// In <body>: the map's box is its own stacking layer, under the sheet and the tab bar.
	return createPortal(
		<>
			<button
				type="button"
				aria-hidden="true"
				tabIndex={-1}
				className={cn('fixed inset-0 z-40 cursor-default', dim && 'bg-black/20')}
				onClick={onClose}
			/>
			<section
				aria-label={title}
				data-testid="phone-map-panel"
				className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75dvh] flex-col rounded-t-xl bg-background pb-[env(safe-area-inset-bottom)] shadow-lg ring-1 ring-foreground/10"
			>
				<header className="flex shrink-0 items-center justify-between border-b py-1 pr-1 pl-4">
					<h2 className="font-heading font-semibold text-base">{title}</h2>
					<button
						type="button"
						aria-label={t('common.close')}
						className="flex size-11 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
						onClick={onClose}
					>
						<X className="size-5" aria-hidden="true" />
					</button>
				</header>
				<div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">{children}</div>
			</section>
		</>,
		document.body,
	)
}
