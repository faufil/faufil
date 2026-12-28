import {
	Ban,
	Check,
	ListOrdered,
	type LucideIcon,
	MapPinPlus,
	MessageCircleReply,
	Navigation,
	Repeat,
	SkipForward,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ReadOnlyValues } from '@/components/read-only-values'
import { cn } from '@/lib/utils'

import type { OperationRow } from './dialogs'
import type { FieldPermission } from './parametres-overview'

// One row per action the field can take without going through the PC. The
// order is the mockup's (op-07); `key` selects the i18n entries under
// `workspace.parametres.permissions`.
export const PERMISSIONS: { field: FieldPermission; key: string; icon: LucideIcon }[] = [
	{ field: 'selfServiceAssetChangeEnabled', key: 'assetChange', icon: Repeat },
	{ field: 'fieldRepliesEnabled', key: 'replies', icon: MessageCircleReply },
	{ field: 'fieldPoiCreationEnabled', key: 'poiCreation', icon: MapPinPlus },
	{ field: 'fieldPoiSelfAssignmentEnabled', key: 'poiSelfAssignment', icon: Navigation },
	{ field: 'fieldTourReorderEnabled', key: 'tourReorder', icon: ListOrdered },
	{ field: 'tourAutoAdvanceEnabled', key: 'tourAutoAdvance', icon: SkipForward },
]

// The Autorisations for whoever may not change them: « Autorisé » or « Interdit ».
export function PermissionValues({ operation }: { operation: OperationRow }) {
	const { t } = useTranslation()
	const label = (key: string) => t(`workspace.parametres.permissions.${key}`)
	return (
		<div className="min-w-0 max-w-xl flex-1">
			<ReadOnlyValues
				rows={PERMISSIONS.map(({ field, key }) => ({
					label: label(`${key}.title`),
					value: label(operation[field] ? 'allowed' : 'denied'),
				}))}
			/>
		</div>
	)
}

// What the crew sees in App Terrain: each action allowed (check) or struck out.
export function PhonePreview({ operation }: { operation: OperationRow }) {
	const { t } = useTranslation()
	return (
		<aside
			aria-label={t('workspace.parametres.permissions.previewTitle')}
			className="flex w-52 shrink-0 flex-col items-center gap-2"
		>
			<span className="text-xs font-medium text-muted-foreground">
				{t('workspace.parametres.permissions.previewTitle')}
			</span>
			<ul className="flex min-h-72 w-full flex-col gap-2 rounded-[2rem] border-8 border-foreground bg-background p-3">
				{PERMISSIONS.map(({ field, key, icon: Icon }) => {
					const allowed = operation[field]
					const Mark = allowed ? Check : Ban
					return (
						<li
							key={field}
							className={cn(
								'flex items-center gap-2 rounded-lg px-2 py-2 text-xs',
								allowed ? 'bg-muted' : 'text-muted-foreground line-through',
							)}
						>
							<Icon aria-hidden="true" className="size-3.5 shrink-0" />
							<span className="min-w-0 flex-1">
								{t(`workspace.parametres.permissions.${key}.title`)}
							</span>
							<Mark
								aria-label={t(`workspace.parametres.permissions.${allowed ? 'allowed' : 'denied'}`)}
								className={cn('size-3.5 shrink-0', allowed && 'text-primary')}
							/>
						</li>
					)
				})}
			</ul>
		</aside>
	)
}
