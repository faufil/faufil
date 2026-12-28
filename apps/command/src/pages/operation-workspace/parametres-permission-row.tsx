import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { SavedIndicator, SettingError, useSettingSave } from '@/components/setting-row'
import { HelpHint } from '@/components/ui/help-hint'
import { Switch } from '@/components/ui/switch'
import { useOptimisticSwitch } from '@/components/use-optimistic-switch'

// One Autorisation: its icon, its name with the « ? » that explains it, and a switch
// that follows the common rules (setting-row.tsx): saved on its own, « Enregistré » once the
// server answers, the reason under the name when it refuses, the focus kept on the switch.
export function PermissionRow({
	i18nKey,
	icon: Icon,
	checked,
	onSave,
}: {
	// Its `.title` names the row, `.title` and `.body` fill the « ? ».
	i18nKey: string
	icon: LucideIcon
	checked: boolean
	onSave: (checked: boolean) => Promise<unknown>
}) {
	const { t } = useTranslation()
	const switchId = useId()
	const errorId = useId()
	const save = useSettingSave()
	const { shown, toggle } = useOptimisticSwitch(checked, (next) => save.run(() => onSave(next)))

	return (
		<div className="flex items-center gap-3.5 px-5 py-4">
			<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
				<Icon aria-hidden="true" className="size-4" />
			</span>
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="flex items-center gap-1.5">
					<label htmlFor={switchId} className="text-sm font-medium">
						{t(`${i18nKey}.title`)}
					</label>
					<HelpHint i18nKey={i18nKey} />
				</span>
				<SettingError id={errorId} state={save.state} />
			</div>
			<SavedIndicator state={save.state} />
			<Switch
				id={switchId}
				checked={shown}
				aria-describedby={save.state.kind === 'error' ? errorId : undefined}
				onCheckedChange={(next) => void toggle(next)}
			/>
		</div>
	)
}
