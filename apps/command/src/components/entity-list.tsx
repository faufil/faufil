import type { ReactNode } from 'react'

interface EntityListProps<T> {
	items: Array<T> | undefined
	isLoading: boolean
	loadingText: string
	emptyText: string
	renderItem: (item: T) => ReactNode
}

// Row-based sibling of EntityGrid — same loading/empty handling, but for
// sections where a grid of Cards is too heavy (Teams/Assets/Members lists).
export function EntityList<T extends { id: string }>({
	items,
	isLoading,
	loadingText,
	emptyText,
	renderItem,
}: EntityListProps<T>) {
	if (isLoading) return <p className="text-muted-foreground">{loadingText}</p>
	if (!items || items.length === 0) return <p className="text-muted-foreground">{emptyText}</p>

	return (
		<div className="flex flex-col divide-y divide-border rounded-lg border border-border">
			{items.map((item) => (
				<div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
					{renderItem(item)}
				</div>
			))}
		</div>
	)
}
