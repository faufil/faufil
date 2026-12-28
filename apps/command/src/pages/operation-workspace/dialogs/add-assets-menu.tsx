// « Ajouter plusieurs moyens » : reprendre les Moyens d'une Opération
// précédente, ou les importer depuis un fichier CSV ou Excel.

import { ChevronDown, ListPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { copyOrganizationsOf } from '@/lib/reuse-assets-selection'

import { useOperationWorkspace } from '../workspace-context'
import { ImportAssetsDialog } from './import-assets-dialog'
import { ReuseAssetsDialog } from './reuse-assets-dialog'

interface AddAssetsMenuProps {
	disabled?: boolean
	variant?: 'default' | 'outline'
}

export function AddAssetsMenu({ disabled, variant = 'outline' }: AddAssetsMenuProps) {
	const ws = useOperationWorkspace()
	const { operationId } = ws
	// Every participating Organization for an Admin, their own for an Éditeur.
	const organizations = copyOrganizationsOf(ws.organizations, ws.myMembership)
	const { t } = useTranslation()
	const [open, setOpen] = useState<'operation' | 'file' | null>(null)
	if (organizations.length === 0) return null

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button variant={variant} disabled={disabled}>
						<ListPlus />
						{t('workspace.parametres.importAssets.addMany')}
						<ChevronDown />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					{/* Without a previous Operation, the dialog says so. */}
					<DropdownMenuItem onSelect={() => setOpen('operation')}>
						{t('workspace.parametres.importAssets.fromOperation')}
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => setOpen('file')}>
						{t('workspace.parametres.importAssets.fromFile')}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{open === 'operation' && (
				<ReuseAssetsDialog
					operationId={operationId}
					organizations={organizations}
					onClose={() => setOpen(null)}
				/>
			)}
			{open === 'file' && (
				<ImportAssetsDialog
					operationId={operationId}
					organizations={organizations}
					onClose={() => setOpen(null)}
				/>
			)}
		</>
	)
}
