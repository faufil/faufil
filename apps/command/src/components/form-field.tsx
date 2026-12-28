import { type ReactNode, cloneElement, isValidElement } from 'react'

import { Label } from '@/components/ui/label'

interface FormFieldProps {
	id: string
	label: string
	error?: string
	children: ReactNode
	// A `HelpHint`, a sibling of the `<Label>`: a button nested in
	// a `<label htmlFor>` breaks its click-forwards-to-control semantics.
	help?: ReactNode
	// A plain-text hint under the field, always visible, distinct
	// from `help`'s glossary chip. The caller drops it when `error` is set, so the
	// two never stack.
	description?: ReactNode
}

interface FieldProps {
	id?: string
	'aria-describedby'?: string
	'aria-invalid'?: boolean | 'true' | 'false'
}

// The field itself (the child carrying `id`) points to its error, or to its hint, and
// says it is invalid: every form gets it without wiring it. A child that wraps the field is
// left alone.
function describedField(id: string, children: ReactNode, error?: string, hasHint?: boolean) {
	if (!isValidElement<FieldProps>(children) || children.props.id !== id) return children
	const own = children.props['aria-describedby']?.split(' ') ?? []
	const linked = error ? `${id}-error` : hasHint ? `${id}-description` : undefined
	const describedBy = [...new Set([...own, ...(linked ? [linked] : [])])].join(' ')
	return cloneElement(children, {
		'aria-describedby': describedBy || undefined,
		'aria-invalid': error ? true : children.props['aria-invalid'],
	})
}

export function FormField({ id, label, error, children, help, description }: FormFieldProps) {
	return (
		<div className="flex flex-col gap-1.5">
			<div className="flex items-center gap-1">
				<Label htmlFor={id}>{label}</Label>
				{help}
			</div>
			{describedField(id, children, error, !!description)}
			{description && (
				<p id={`${id}-description`} className="text-sm text-muted-foreground">
					{description}
				</p>
			)}
			{error && (
				<p id={`${id}-error`} className="text-sm text-destructive">
					{error}
				</p>
			)}
		</div>
	)
}
