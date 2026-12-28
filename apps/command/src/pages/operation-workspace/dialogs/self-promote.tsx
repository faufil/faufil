import type { OperationRole } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

const ROLES: readonly OperationRole[] = ['ADMIN', 'EDITOR', 'MEMBER', 'OBSERVER', 'ACTEUR']

// Auto-promotion: an Organization Editor/Admin with no Operation
// Role picks one for themselves. The form alone, so the Organization's list of
// Operations can show it in a dialog and open the Operation once joined.
export function SelfPromoteForm({
	operationId,
	organizationId,
	onPromoted,
}: {
	operationId: string
	organizationId: string
	onPromoted?: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [role, setRole] = useState<OperationRole>('EDITOR')

	const selfPromote = useMutation(
		trpc.operationMember.selfPromote.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.operationMember.list.queryKey({ operationId }),
				})
				queryClient.invalidateQueries({ queryKey: trpc.operationMember.listMine.queryKey() })
				onPromoted?.()
			},
		}),
	)

	return (
		<div className="flex flex-col gap-3">
			<p className="text-sm text-muted-foreground">{t('operationMembers.selfPromoteHint')}</p>
			<div className="flex items-end gap-2">
				<FormField id="self-promote-role" label={t('operationMembers.selfPromoteRole')}>
					<Select
						id="self-promote-role"
						value={role}
						onChange={(e) => setRole(e.target.value as OperationRole)}
					>
						{ROLES.map((value) => (
							<option key={value} value={value}>
								{t(`operationMembers.role.${value}`)}
							</option>
						))}
					</Select>
				</FormField>
				<Button
					disabled={selfPromote.isPending}
					onClick={() => selfPromote.mutate({ operationId, organizationId, role })}
				>
					{t('operationMembers.selfPromoteSubmit')}
				</Button>
			</div>
		</div>
	)
}

// Shown inside an Operation to an Organization Editor/Admin who has no Operation
// Role on it yet.
export function SelfPromotePrompt({
	operationId,
	organizationId,
}: { operationId: string; organizationId: string }) {
	const { t } = useTranslation()
	return (
		<Card>
			<CardHeader>
				<CardTitle>{t('operationMembers.selfPromoteTitle')}</CardTitle>
			</CardHeader>
			<CardContent>
				<SelfPromoteForm operationId={operationId} organizationId={organizationId} />
			</CardContent>
		</Card>
	)
}
