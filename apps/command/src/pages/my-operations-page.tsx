import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { EntityGrid } from '@/components/entity-grid'
import { OperationListItem } from '@/components/operation-list-item'
import { OperationRoleBadge } from '@/components/operation-role-badge'
import { PageTitle } from '@/components/page-title'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'

function PendingInvitationsSection() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const { data: invitations } = useQuery(trpc.operationInvitation.listMine.queryOptions())

	const accept = useMutation(
		trpc.operationInvitation.accept.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.operationInvitation.listMine.queryKey() })
				queryClient.invalidateQueries({ queryKey: trpc.operationMember.listMine.queryKey() })
			},
		}),
	)
	const decline = useMutation(
		trpc.operationInvitation.decline.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({ queryKey: trpc.operationInvitation.listMine.queryKey() }),
		}),
	)

	if (!invitations || invitations.length === 0) return null

	return (
		<section className="flex flex-col gap-3">
			<SectionHeader title={t('invitations.pendingTitle')} level="section" />
			<EntityGrid
				items={invitations}
				isLoading={false}
				loadingText=""
				emptyText=""
				renderItem={(invitation) => (
					<Card>
						<CardHeader>
							<CardTitle>{invitation.operationName}</CardTitle>
						</CardHeader>
						<CardContent>
							<OperationRoleBadge role={invitation.role} />
						</CardContent>
						<CardFooter className="flex items-center gap-2">
							<Button
								size="sm"
								disabled={accept.isPending}
								onClick={() => accept.mutate({ id: invitation.id })}
							>
								{t('invitations.accept')}
							</Button>
							<Button
								size="sm"
								variant="outline"
								disabled={decline.isPending}
								onClick={() => decline.mutate({ id: invitation.id })}
							>
								{t('invitations.decline')}
							</Button>
						</CardFooter>
					</Card>
				)}
			/>
		</section>
	)
}

export function MyOperationsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()

	const { data: operations, isLoading } = useQuery(trpc.operationMember.listMine.queryOptions())

	return (
		<div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4">
			<PageTitle title={t('myOperations.title')} />

			<PendingInvitationsSection />

			<section className="flex flex-col gap-3">
				{isLoading && <p className="text-sm text-muted-foreground">{t('operations.loading')}</p>}
				{!isLoading && operations?.length === 0 && (
					<p className="text-sm text-muted-foreground">{t('myOperations.empty')}</p>
				)}
				<div className="flex flex-col gap-3">
					{operations?.map((member) => (
						<OperationListItem
							key={member.operation.id}
							operation={member.operation}
							roleBadge={<OperationRoleBadge role={member.role} />}
						/>
					))}
				</div>
			</section>
		</div>
	)
}
