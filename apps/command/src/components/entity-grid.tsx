import { Fragment, type ReactNode } from 'react'

interface EntityGridProps<T> {
	items: Array<T> | undefined
	isLoading: boolean
	loadingText: string
	emptyText: string
	renderItem: (item: T) => ReactNode
}

export function EntityGrid<T extends { id: string }>({
	items,
	isLoading,
	loadingText,
	emptyText,
	renderItem,
}: EntityGridProps<T>) {
	if (isLoading) return <p className="text-muted-foreground">{loadingText}</p>
	if (!items || items.length === 0) return <p className="text-muted-foreground">{emptyText}</p>

	return (
		<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{items.map((item) => (
				<Fragment key={item.id}>{renderItem(item)}</Fragment>
			))}
		</div>
	)
}
