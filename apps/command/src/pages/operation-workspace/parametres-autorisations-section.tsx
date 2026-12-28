import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Card } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'

import type { OperationRow } from './dialogs'
import { PermissionRow } from './parametres-permission-row'
import { PERMISSIONS, PermissionValues, PhonePreview } from './parametres-permissions'
import { useSectionBoxClass } from './phone/phone-parametres-layout'

interface AutorisationsSectionProps {
	operation: OperationRow
	// An Operation Admin's, on an open Operation (parametres-access.ts).
	editable: boolean
}

export function AutorisationsSection({ operation, editable }: AutorisationsSectionProps) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const updateOperation = useMutation(
		trpc.operation.update.mutationOptions({
			// The reason a switch was refused is written under it (setting-row.tsx).
			meta: { suppressErrorToast: true },
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operation.id }),
				}),
		}),
	)

	return (
		<div className={useSectionBoxClass('autorisations')}>
			{editable ? (
				<Card className="min-w-0 max-w-xl flex-1 gap-0 divide-y divide-border py-0">
					{PERMISSIONS.map(({ field, key, icon }) => (
						<PermissionRow
							key={field}
							i18nKey={`workspace.parametres.permissions.${key}`}
							icon={icon}
							checked={operation[field]}
							onSave={(checked) =>
								updateOperation.mutateAsync({ id: operation.id, [field]: checked })
							}
						/>
					))}
				</Card>
			) : (
				<PermissionValues operation={operation} />
			)}
			<PhonePreview operation={operation} />
		</div>
	)
}
