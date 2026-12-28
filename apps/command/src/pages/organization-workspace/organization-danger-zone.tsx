import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { LayoutTemplate, Map as MapIcon, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	DeleteWithLossesDialog,
	type DeletionLoss,
	SOLID_DESTRUCTIVE,
} from '@/components/delete-with-losses-dialog'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

// What deleting an Organization removes (organization-deletion.ts): its members, the
// Operations it alone follows, its Modèles and settings. No export: an Organization has none.
export function organizationDeletionLosses(
	t: (key: string, options?: Record<string, unknown>) => string,
	memberCount: number | undefined,
): DeletionLoss[] {
	return [
		{
			icon: Users,
			label:
				memberCount === undefined
					? t('organizations.deleteDialog.membersUnknown')
					: t('organizations.deleteDialog.members', { count: memberCount }),
		},
		{ icon: MapIcon, label: t('organizations.deleteDialog.operations') },
		{ icon: LayoutTemplate, label: t('organizations.deleteDialog.templates') },
	]
}

// org-06 — deletion sits apart from the settings, in its own red band. Admin only,
// as `organization.delete` is: an Éditeur would only meet a FORBIDDEN.
export function OrganizationDangerZone({ id, name }: { id: string; name: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const navigate = useNavigate()
	const [isDeleting, setIsDeleting] = useState(false)

	// Same query as the menu's count of people, already loaded.
	const { data: members } = useQuery(
		trpc.organizationMember.list.queryOptions({ organizationId: id }),
	)

	const deleteOrganization = useMutation(
		trpc.organization.delete.mutationOptions({
			meta: { suppressErrorToast: true }, // shown in the dialog
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.organization.list.queryKey() })
				navigate({ to: '/' })
			},
		}),
	)

	return (
		<section className="mt-2 flex items-center gap-4 rounded-xl bg-destructive/10 px-4 py-3.5 text-destructive">
			<Trash2 className="size-5 shrink-0" aria-hidden="true" />
			<div className="flex min-w-0 flex-1 flex-col">
				<h3 className="text-sm font-semibold">{t('organizations.danger.title')}</h3>
				<p className="text-xs">{t('organizations.danger.body')}</p>
			</div>
			<Button size="lg" className={SOLID_DESTRUCTIVE} onClick={() => setIsDeleting(true)}>
				{t('organizations.danger.action')}
			</Button>
			<DeleteWithLossesDialog
				open={isDeleting}
				onOpenChange={setIsDeleting}
				name={name}
				losses={organizationDeletionLosses(t, members?.length)}
				note={t('organizations.deleteDialog.shared')}
				typeNameLabel={t('organizations.deleteDialog.typeName')}
				isPending={deleteOrganization.isPending}
				error={deleteOrganization.error}
				onConfirm={() => deleteOrganization.mutate({ id })}
			/>
		</section>
	)
}
