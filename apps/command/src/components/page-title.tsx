import { usePageLabel } from '@/lib/document-title'
import { cn } from '@/lib/utils'

// The one h1 of a page, at the same size on every page, and the page's name in the
// browser tab (« Personnes · Secours Val »). `label` when the tab says it shorter.
export function PageTitle({
	title,
	label = title,
	className,
}: {
	title: string
	label?: string
	className?: string
}) {
	usePageLabel(label)
	return <h1 className={cn('text-2xl font-semibold', className)}>{title}</h1>
}
