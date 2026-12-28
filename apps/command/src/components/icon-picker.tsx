import type { IconName } from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { IconPickerGrid } from '@/components/icon-picker-grid'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

// Most callers import the map from here, next to the picker that shows it.
export { ICON_COMPONENTS }

interface IconPickerProps {
	value: IconName
	onChange: (name: IconName) => void
	disabled?: boolean
}

export function IconPicker({ value, onChange, disabled }: IconPickerProps) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	// `value` is typed IconName, but a type template stored by a newer app
	// version can carry a key this build's ICON_NAMES doesn't know yet —
	// fall back to a generic pin rather than render `undefined`.
	const SelectedIcon = ICON_COMPONENTS[value] ?? ICON_COMPONENTS.MapPin

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="outline"
					size="icon"
					disabled={disabled}
					aria-label={t(`iconPicker.names.${value}`, { defaultValue: '' }) || undefined}
				>
					<SelectedIcon />
				</Button>
			</PopoverTrigger>
			{/* Bounded by the room the screen leaves, so it scrolls inside a dialog too. */}
			<PopoverContent className="flex max-h-[min(28rem,var(--radix-popover-content-available-height,28rem))] w-80 flex-col">
				<IconPickerGrid
					value={value}
					onChoose={(name) => {
						onChange(name)
						setOpen(false)
					}}
				/>
			</PopoverContent>
		</Popover>
	)
}
