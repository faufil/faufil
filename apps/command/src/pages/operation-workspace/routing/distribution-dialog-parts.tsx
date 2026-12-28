import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { DialogClose, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

// The header and footer of « Nouveau routage » (`distribution-dialog.tsx`).

export function DialogHeaderBar({ step }: { step: 1 | 2 }) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5 pb-3">
			<div className="flex flex-col gap-1">
				<DialogTitle className="text-xl">{t('workspace.routing.newRouting')}</DialogTitle>
				<DialogDescription aria-live="polite">
					{t(`workspace.routing.distribution.stepHint${step}`)}
				</DialogDescription>
			</div>
			<ol
				aria-label={t('workspace.routing.distribution.steps')}
				className="flex items-center gap-3"
			>
				{([1, 2] as const).map((number) => (
					<li
						key={number}
						aria-current={number === step ? 'step' : undefined}
						className={cn(
							'flex items-center gap-2',
							number === step ? 'font-semibold' : 'text-muted-foreground',
						)}
					>
						<span
							className={cn(
								'flex size-5.5 items-center justify-center rounded-full text-xs font-semibold',
								number === step ? 'bg-primary text-primary-foreground' : 'bg-muted',
							)}
						>
							{number}
						</span>
						{t(`workspace.routing.distribution.step${number}`)}
					</li>
				))}
			</ol>
			<DialogClose asChild>
				<Button variant="ghost" size="icon-sm" aria-label={t('common.close')}>
					<X />
				</Button>
			</DialogClose>
		</div>
	)
}

export function FooterStatus({
	step,
	applyFailed,
	stale,
	loadFailed,
	proposeFailed,
	computing,
}: {
	step: 1 | 2
	applyFailed: boolean
	stale: boolean
	loadFailed: boolean
	proposeFailed: boolean
	computing: boolean
}) {
	const { t } = useTranslation()
	const errorKey = applyFailed
		? stale
			? 'stale'
			: 'applyError'
		: loadFailed
			? 'loadError'
			: proposeFailed
				? 'proposeError'
				: null
	if (errorKey) {
		return (
			<p role="alert" className="text-destructive">
				{t(`workspace.routing.distribution.${errorKey}`)}
			</p>
		)
	}
	return (
		<output className="block text-muted-foreground">
			{computing
				? t('workspace.routing.distribution.computing')
				: t(`workspace.routing.distribution.footer${step}`)}
		</output>
	)
}

export function FooterAction({
	stale,
	reviewing,
	canApply,
	canPropose,
	onRecompute,
	onApply,
	onPropose,
}: {
	stale: boolean
	reviewing: boolean
	canApply: boolean
	canPropose: boolean
	onRecompute: () => void
	onApply: () => void
	onPropose: () => void
}) {
	const { t } = useTranslation()
	if (stale) {
		return <Button onClick={onRecompute}>{t('workspace.routing.distribution.recompute')}</Button>
	}
	if (reviewing) {
		return (
			<Button disabled={!canApply} onClick={onApply}>
				{t('workspace.routing.distribution.apply')}
			</Button>
		)
	}
	return (
		<Button disabled={!canPropose} onClick={onPropose}>
			{t('workspace.routing.distribution.propose')}
		</Button>
	)
}
