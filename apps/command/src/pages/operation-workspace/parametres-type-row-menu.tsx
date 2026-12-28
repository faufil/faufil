import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Building2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { isOrgAdmin } from '@/lib/authorization'
import { useTRPC } from '@/lib/trpc'

import type { TypeCatalog } from './parametres-types-banner'
import type { RowMoves } from './phone/phone-settings-row'
import { useOperationWorkspace } from './workspace-context'

// ⋯ of a Type: edit, "Enregistrer comme modèle" (owning Organization's Admin only), delete.
// On a phone, where nothing is dragged, also « Monter » and « Descendre » (`moves`).
export function TypeRowMenu({
	catalog,
	typeId,
	name,
	onEdit,
	onDelete,
	moves,
}: {
	catalog: TypeCatalog
	typeId: string
	name: string
	onEdit: () => void
	onDelete: () => void
	moves?: RowMoves
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const ws = useOperationWorkspace()
	const save = useMutation(
		trpc.typeTemplateCopy.saveAsTemplate.mutationOptions({
			onSuccess: () => {
				toast(t('workspace.parametres.types.savedAsTemplate'))
				for (const router of [trpc.assetTypeTemplate, trpc.poiTypeTemplate, trpc.zoneTypeTemplate])
					queryClient.invalidateQueries({ queryKey: router.list.queryKey() })
			},
		}),
	)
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
				{moves?.up && (
					<DropdownMenuItem onSelect={moves.up}>
						<ArrowUp />
						{t('workspace.parametres.types.moveUp')}
					</DropdownMenuItem>
				)}
				{moves?.down && (
					<DropdownMenuItem onSelect={moves.down}>
						<ArrowDown />
						{t('workspace.parametres.types.moveDown')}
					</DropdownMenuItem>
				)}
				{isOrgAdmin(ws.organization?.myRole) && (
					<DropdownMenuItem onSelect={() => save.mutate({ catalog, typeId })}>
						<Building2 />
						{t('workspace.parametres.types.saveAsTemplate')}
					</DropdownMenuItem>
				)}
				<DropdownMenuItem variant="destructive" onSelect={onDelete}>
					<Trash2 />
					{t('common.delete')}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
