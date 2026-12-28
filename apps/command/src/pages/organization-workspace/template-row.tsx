import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { TypeRow } from '@/pages/operation-workspace/parametres-types-sections'

// The pieces every Type Template list of the Modèles pages shares (org-03).

type Catalog = 'assetTypeTemplate' | 'poiTypeTemplate' | 'zoneTypeTemplate'

// One write carrying the whole ordered list; the server
// renumbers and returns the catalog, so the list refetches rather than trusting local state.
export function useReorderTemplates(catalog: Catalog, organizationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const options = {
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: trpc[catalog].list.queryKey({ organizationId }) }),
	}
	const reorder = {
		assetTypeTemplate: useMutation(trpc.assetTypeTemplate.reorder.mutationOptions(options)),
		poiTypeTemplate: useMutation(trpc.poiTypeTemplate.reorder.mutationOptions(options)),
		zoneTypeTemplate: useMutation(trpc.zoneTypeTemplate.reorder.mutationOptions(options)),
	}[catalog]
	return (orderedIds: string[]) => reorder.mutate({ organizationId, orderedIds })
}

// ⋯ of a Template: edit, delete. No "add to the Operations under way" (a deliberate choice).
function TemplateRowMenu({
	name,
	onEdit,
	onDelete,
}: {
	name: string
	onEdit: () => void
	onDelete: () => void
}) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={t('workspace.parametres.types.actions', { name })}
				>
					<MoreHorizontal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-auto whitespace-nowrap">
				<DropdownMenuItem onSelect={onEdit}>
					<Pencil />
					{t('common.edit')}
				</DropdownMenuItem>
				<DropdownMenuItem variant="destructive" onSelect={onDelete}>
					<Trash2 />
					{t('common.delete')}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

// One row: marker, name, the page's own columns, then ⋯ for who may manage.
export function TemplateRow<T extends { name: string }>({
	item,
	marker,
	name,
	canManage,
	onEdit,
	onDelete,
	children,
}: {
	item: T
	marker: ReactNode
	name: ReactNode
	canManage: boolean
	onEdit: (item: T) => void
	onDelete: (item: T) => void
	children?: ReactNode
}) {
	// On a phone the page's columns go under the name, which keeps its width.
	const compact = useCompactLayout()
	const stacked = compact && children
	return (
		<TypeRow
			marker={marker}
			name={
				stacked ? (
					<span className="flex min-w-0 flex-col gap-0.5">
						{name}
						<span className="font-normal">{children}</span>
					</span>
				) : (
					name
				)
			}
		>
			{!stacked && children}
			<span className="w-8">
				{canManage && (
					<TemplateRowMenu
						name={item.name}
						onEdit={() => onEdit(item)}
						onDelete={() => onDelete(item)}
					/>
				)}
			</span>
		</TypeRow>
	)
}
