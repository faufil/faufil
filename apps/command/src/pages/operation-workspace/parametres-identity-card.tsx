import { updateOperationInputSchema } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ReadOnlyValues } from '@/components/read-only-values'
import { TextSettingField } from '@/components/text-setting-field'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'

import type { OperationRow } from './dialogs'

// The Operation's name and type, first on « Général ». The name saves on its
// own (the common save rules), its failure written under the field. Whoever may not rename it
// reads both as values.
type OperationIdentityCardProps = { operation: OperationRow; editable: boolean }

export function OperationIdentityCard({ operation, editable }: OperationIdentityCardProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const renameOperation = useMutation(
		trpc.operation.update.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operation.id }),
				}),
		}),
	)
	const typeLabel =
		operation.type === 'TRAINING' ? t('operations.typeTraining') : t('operations.typeReal')

	if (!editable) {
		return (
			<ReadOnlyValues
				rows={[
					{ label: t('operations.name'), value: operation.name },
					{ label: t('operations.type'), value: typeLabel },
				]}
			/>
		)
	}
	return (
		<Card>
			<CardContent className="flex flex-col gap-5">
				<TextSettingField
					label={t('operations.name')}
					value={operation.name}
					schema={updateOperationInputSchema.innerType().shape.name.unwrap()}
					disabled={false}
					onSave={(name) => renameOperation.mutateAsync({ id: operation.id, name })}
				/>
				<div className="flex flex-col gap-1.5">
					<span className="text-sm font-medium">{t('operations.type')}</span>
					<div className="flex items-center gap-2">
						<Badge variant="secondary">{typeLabel}</Badge>
						<span className="flex items-center gap-1 text-xs text-muted-foreground">
							<Lock aria-hidden="true" className="size-3" />
							{t('workspace.parametres.typeReadOnlyHint')}
						</span>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}
