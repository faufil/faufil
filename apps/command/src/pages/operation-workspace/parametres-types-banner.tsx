import type { IconName } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { useTRPC } from '@/lib/trpc'

import { useTypesAccess } from './parametres-access'
import { useOperationWorkspace } from './workspace-context'

// The three Type catalogs of an Operation, named as the server names them.
export type TypeCatalog = 'asset' | 'poi' | 'zone'

const MODELS_PAGE = {
	asset: '/organizations/$organizationId/models/asset-types',
	poi: '/organizations/$organizationId/models/poi-types',
	zone: '/organizations/$organizationId/models/zone-types',
} as const

// Refreshes the Operation's own catalog after a copy into it.
export function useInvalidateTypes(catalog: TypeCatalog) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { operationId } = useOperationWorkspace()
	const keys = {
		asset: trpc.assetType.list.queryKey({ operationId }),
		poi: trpc.poiType.list.queryKey({ operationId }),
		zone: trpc.zoneType.list.queryKey({ operationId }),
	}
	return () => {
		queryClient.invalidateQueries({ queryKey: keys[catalog] })
		queryClient.invalidateQueries({ queryKey: trpc.typeTemplateCopy.templates.queryKey() })
	}
}

// Under the title of each Type page: where the catalog came from, linked to
// the Organization's Templates for whoever may read them (a member of the owning
// Organization).
export function TypesSubtitle({ catalog }: { catalog: TypeCatalog }) {
	const { t } = useTranslation()
	const organization = useOperationWorkspace().organization
	if (!organization?.myRole) return t('workspace.parametres.types.subtitle')
	return (
		<Trans
			i18nKey="workspace.parametres.types.subtitleLinked"
			components={{
				models: (
					<Link
						to={MODELS_PAGE[catalog]}
						params={{ organizationId: organization.id }}
						className="underline underline-offset-2 hover:text-foreground"
					/>
				),
			}}
		/>
	)
}

// "Reprendre un modèle": copies a newer Template into the Operation, beside "Créer un type".
export function FromTemplatesButton({ catalog }: { catalog: TypeCatalog }) {
	const { t } = useTranslation()
	const ws = useOperationWorkspace()
	const [open, setOpen] = useState(false)
	const { canEdit } = useTypesAccess()
	if (!ws.organization || !canEdit) return null
	return (
		<>
			<Button variant="outline" size="sm" onClick={() => setOpen(true)}>
				<Download />
				{t('workspace.parametres.types.fromTemplates')}
			</Button>
			{open && <FromTemplatesDialog catalog={catalog} onClose={() => setOpen(false)} />}
		</>
	)
}

function FromTemplatesDialog({ catalog, onClose }: { catalog: TypeCatalog; onClose: () => void }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { operationId } = useOperationWorkspace()
	const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
	const invalidate = useInvalidateTypes(catalog)
	const { data: templates } = useQuery(
		trpc.typeTemplateCopy.templates.queryOptions({ operationId, catalog }),
	)
	const copy = useMutation(
		trpc.typeTemplateCopy.copyFromTemplates.mutationOptions({
			onSuccess: () => {
				invalidate()
				onClose()
			},
		}),
	)

	function toggle(id: string) {
		const next = new Set(checked)
		if (!next.delete(id)) next.add(id)
		setChecked(next)
	}

	return (
		<Dialog open onOpenChange={(next) => !next && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('workspace.parametres.types.fromTemplates')}</DialogTitle>
				</DialogHeader>
				{templates?.length === 0 && (
					<p className="text-sm text-muted-foreground">
						{t('workspace.parametres.types.noTemplates')}
					</p>
				)}
				<ul className="flex max-h-96 flex-col gap-1 overflow-y-auto">
					{templates?.map((template) => {
						const Icon = template.icon ? (ICON_COMPONENTS[template.icon as IconName] ?? null) : null
						return (
							<li key={template.id}>
								<label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent">
									<input
										type="checkbox"
										checked={checked.has(template.id)}
										onChange={() => toggle(template.id)}
									/>
									{Icon ? (
										<Icon className="size-4" style={{ color: template.color ?? undefined }} />
									) : (
										<span
											className="size-4 rounded-sm border-2"
											style={{ borderColor: template.color ?? undefined }}
										/>
									)}
									<span className="flex-1">{template.name}</span>
									{template.alreadyPresent && (
										<span className="text-xs text-muted-foreground">
											{t('workspace.parametres.types.alreadyPresent')}
										</span>
									)}
								</label>
							</li>
						)
					})}
				</ul>
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						{t('common.cancel')}
					</Button>
					<Button
						disabled={checked.size === 0 || copy.isPending}
						onClick={() => copy.mutate({ operationId, catalog, templateIds: [...checked] })}
					>
						{t('workspace.parametres.types.copy', { count: checked.size })}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
