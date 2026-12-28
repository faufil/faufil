import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

interface FormCardProps {
	children: ReactNode
	className?: string
	saveLabel: string
	isSubmitting?: boolean
	cancelLabel?: string
	onCancel?: () => void
}

// Card + field-stack + Cancel/Save footer chrome for an inline settings form,
// per the "App PC" Claude Design project's FormCard. Field content (FormField,
// ImageUploadField, etc.) is passed as children rather than a declarative
// field-list, so it composes with react-hook-form call sites unchanged.
export function FormCard({
	children,
	className,
	saveLabel,
	isSubmitting,
	cancelLabel,
	onCancel,
}: FormCardProps) {
	return (
		<Card className={className}>
			<CardContent className="flex flex-col gap-6 py-2">{children}</CardContent>
			<div className="mt-1 flex justify-end gap-2 border-t border-border/50 px-4 pt-4">
				{onCancel && (
					<Button type="button" variant="outline" onClick={onCancel}>
						{cancelLabel}
					</Button>
				)}
				<Button type="submit" disabled={isSubmitting}>
					{saveLabel}
				</Button>
			</div>
		</Card>
	)
}
