import { Plus } from 'lucide-react'
import type { ComponentProps, FormEventHandler, ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog'

interface CreateEntityDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	label: string
	// A trigger worded apart from the dialog title. Defaults to `label`.
	triggerLabel?: string
	isSubmitting: boolean
	onSubmit: FormEventHandler<HTMLFormElement>
	children: ReactNode
	triggerSize?: 'default' | 'sm'
	triggerDisabled?: boolean
	// Demotes a trigger that isn't its screen's primary action off the green styling.
	triggerVariant?: ComponentProps<typeof Button>['variant']
	// False when the caller drives `open` and has its own entry point.
	showTrigger?: boolean
	triggerClassName?: string
	triggerIcon?: ReactNode // "+" by default.
}

export function CreateEntityDialog({
	open,
	onOpenChange,
	label,
	triggerLabel,
	isSubmitting,
	onSubmit,
	children,
	triggerSize = 'default',
	triggerDisabled = false,
	triggerVariant = 'default',
	showTrigger = true,
	triggerClassName,
	triggerIcon = <Plus />,
}: CreateEntityDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			{showTrigger && (
				<DialogTrigger asChild>
					<Button
						size={triggerSize}
						variant={triggerVariant}
						disabled={triggerDisabled}
						className={triggerClassName}
					>
						{triggerIcon}
						{triggerLabel ?? label}
					</Button>
				</DialogTrigger>
			)}
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{label}</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
					{children}
					<Button type="submit" disabled={isSubmitting}>
						{label}
					</Button>
				</form>
			</DialogContent>
		</Dialog>
	)
}
