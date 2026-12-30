import type { ReactNode } from 'react'

import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

import { Help, useTouchTargets } from './touch-targets'

// The small pieces of the « Affichage de la carte » panel (map-display-panel.tsx).

export function SectionTitle({ children, help }: { children: ReactNode; help?: string }) {
	const touch = useTouchTargets()
	return (
		<div className="flex items-center gap-1">
			<h3 className={cn('font-heading font-semibold', touch ? 'text-base' : 'text-[13px]')}>
				{children}
			</h3>
			{help && <Help i18nKey={help} />}
		</div>
	)
}

/** A name, its "?" when it has one, and what sets it on the right. */
export function SettingRow({
	label,
	help,
	children,
}: {
	label: string
	help?: string
	children: ReactNode
}) {
	const touch = useTouchTargets()
	return (
		<div
			className={cn(
				'flex items-center gap-2',
				touch ? 'min-h-12 gap-3 text-base' : 'min-h-[34px] text-sm',
			)}
		>
			<span className="flex flex-1 items-center gap-1">
				{label}
				{help && <Help i18nKey={help} />}
			</span>
			{children}
		</div>
	)
}

export function SettingSwitch(props: {
	label: string
	help?: string
	checked: boolean
	onChange: (checked: boolean) => void
	testId?: string
}) {
	const touch = useTouchTargets()
	return (
		<SettingRow label={props.label} help={props.help}>
			<Switch
				aria-label={props.label}
				checked={props.checked}
				onCheckedChange={props.onChange}
				className={cn(
					'data-[state=unchecked]:bg-muted-foreground/60 dark:data-[state=unchecked]:bg-muted-foreground/40',
					// On a phone, the switch answers 11 px above and below its 22 px.
					touch && 'relative after:absolute after:-inset-x-1 after:-inset-y-[11px]',
				)}
				data-testid={props.testId}
			/>
		</SettingRow>
	)
}
