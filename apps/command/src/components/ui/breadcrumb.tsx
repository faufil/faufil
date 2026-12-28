import { createLink } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Slot } from 'radix-ui'
import type * as React from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

// `createLink` is TanStack Router's supported way to wrap `Link` in a styled
// component while preserving its `to`/`params` generic type-checking — a
// plain `React.ComponentProps<typeof Link>` prop type loses that inference.
const BreadcrumbLink = createLink(function BreadcrumbLinkAnchor({
	className,
	...props
}: React.ComponentProps<'a'>) {
	return (
		<a
			data-slot="breadcrumb-link"
			className={cn('transition-colors hover:text-foreground', className)}
			{...props}
		/>
	)
})

function Breadcrumb({ className, ...props }: React.ComponentProps<'nav'>) {
	const { t } = useTranslation()
	return (
		<nav data-slot="breadcrumb" aria-label={t('nav.breadcrumb')} className={className} {...props} />
	)
}

function BreadcrumbList({ className, ...props }: React.ComponentProps<'ol'>) {
	return (
		<ol
			data-slot="breadcrumb-list"
			className={cn('flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground', className)}
			{...props}
		/>
	)
}

function BreadcrumbItem({ className, ...props }: React.ComponentProps<'li'>) {
	return (
		<li
			data-slot="breadcrumb-item"
			className={cn('flex items-center gap-1.5', className)}
			{...props}
		/>
	)
}

function BreadcrumbPage({
	className,
	asChild = false,
	...props
}: React.ComponentProps<'span'> & { asChild?: boolean }) {
	// `asChild` lets the current-page crumb also be the page's `<h1>` (see
	// operation-detail-page.tsx) — the breadcrumb text is otherwise the only
	// title this page shows, so it needs real heading semantics for a11y/tests.
	const Comp = asChild ? Slot.Root : 'span'
	return (
		<Comp
			data-slot="breadcrumb-page"
			aria-current="page"
			className={cn('font-medium text-foreground', className)}
			{...props}
		/>
	)
}

function BreadcrumbSeparator({ className, ...props }: React.ComponentProps<'span'>) {
	return (
		<span
			data-slot="breadcrumb-separator"
			role="presentation"
			aria-hidden="true"
			className={cn('[&>svg]:size-3.5', className)}
			{...props}
		>
			<ChevronRight />
		</span>
	)
}

export {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
}
