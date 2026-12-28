import type { IconName, IconTheme } from '@faufil/domain'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
	type GridPosition,
	type IconText,
	groupIconsByTheme,
	moveInSections,
	searchIcons,
} from '@/lib/icon-search'
import { cn } from '@/lib/utils'

const COLUMNS = 8
const GROUPS = groupIconsByTheme()

interface Section {
	theme: IconTheme | null
	icons: IconName[]
}

interface IconPickerGridProps {
	// null = no icon chosen yet.
	value: IconName | null
	onChoose: (name: IconName) => void
}

// The picker's body: a search field, then the icons grouped by theme, or the
// search results. Arrows move between icons, Enter chooses, Escape closes (Popover).
export function IconPickerGrid({ value, onChoose }: IconPickerGridProps) {
	const { t } = useTranslation()
	const [query, setQuery] = useState('')
	const searchRef = useRef<HTMLInputElement>(null)
	const gridRef = useRef<HTMLDivElement>(null)
	const text = useMemo<IconText>(
		() => ({
			label: (name) => t(`iconPicker.names.${name}`),
			keywords: (name) => t(`iconPicker.keywords.${name}`),
		}),
		[t],
	)
	const sections: Section[] =
		query.trim() === '' ? GROUPS : [{ theme: null, icons: searchIcons(query, text) }]
	const visible = sections.flatMap((section) => section.icons)
	const tabStop = value && visible.includes(value) ? value : visible[0]

	// On open, the chosen icon is in view, even far down the list. A frame later, once
	// the popover is laid out; the grid scrolls itself, not the page.
	useEffect(() => {
		const frame = requestAnimationFrame(() => {
			const grid = gridRef.current
			const chosen = grid?.querySelector('[aria-pressed="true"]')
			if (!grid || !chosen) return
			const offset = chosen.getBoundingClientRect().top - grid.getBoundingClientRect().top
			grid.scrollTop += offset - grid.clientHeight / 2
		})
		return () => cancelAnimationFrame(frame)
	}, [])

	function focusAt(position: GridPosition | null) {
		if (position === null) return searchRef.current?.focus()
		gridRef.current
			?.querySelector<HTMLButtonElement>(
				`[data-section="${position.section}"][data-index="${position.index}"]`,
			)
			?.focus()
	}

	function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		// Enter must not submit the Type form the picker sits in.
		if (event.key === 'Enter') {
			event.preventDefault()
			if (visible[0]) onChoose(visible[0])
		} else if (event.key === 'ArrowDown') {
			event.preventDefault()
			const first = sections.findIndex((section) => section.icons.length > 0)
			if (first !== -1) focusAt({ section: first, index: 0 })
		}
	}

	function onIconKeyDown(event: KeyboardEvent<HTMLButtonElement>, from: GridPosition) {
		if (!event.key.startsWith('Arrow')) return
		event.preventDefault()
		focusAt(
			moveInSections(
				sections.map((section) => section.icons),
				from,
				event.key,
				COLUMNS,
			),
		)
	}

	return (
		<div className="flex min-h-0 flex-col gap-2">
			<Input
				ref={searchRef}
				autoFocus
				value={query}
				onChange={(event) => setQuery(event.target.value)}
				onKeyDown={onSearchKeyDown}
				placeholder={t('iconPicker.search')}
				aria-label={t('iconPicker.search')}
			/>
			<div ref={gridRef} className="-mx-1 min-h-0 overflow-y-auto px-1">
				{visible.length === 0 && (
					<output className="block py-4 text-center text-sm text-muted-foreground">
						{t('iconPicker.empty', { query: query.trim() })}
					</output>
				)}
				{sections.map((section, sectionIndex) =>
					section.icons.length === 0 ? null : (
						<section
							key={section.theme ?? 'results'}
							aria-label={section.theme ? t(`iconPicker.themes.${section.theme}`) : undefined}
							className="pb-2"
						>
							{section.theme && (
								<h3 className="pb-1 text-xs font-medium text-muted-foreground">
									{t(`iconPicker.themes.${section.theme}`)}
								</h3>
							)}
							<div className="grid grid-cols-8 gap-1">
								{section.icons.map((name, index) => (
									<IconButton
										key={name}
										name={name}
										label={text.label(name)}
										selected={name === value}
										tabbable={name === tabStop}
										position={{ section: sectionIndex, index }}
										onChoose={onChoose}
										onKeyDown={onIconKeyDown}
									/>
								))}
							</div>
						</section>
					),
				)}
			</div>
		</div>
	)
}

interface IconButtonProps {
	name: IconName
	label: string
	selected: boolean
	tabbable: boolean
	position: GridPosition
	onChoose: (name: IconName) => void
	onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, from: GridPosition) => void
}

function IconButton({
	name,
	label,
	selected,
	tabbable,
	position,
	onChoose,
	onKeyDown,
}: IconButtonProps) {
	const Icon = ICON_COMPONENTS[name]
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					aria-label={label}
					aria-pressed={selected}
					tabIndex={tabbable ? 0 : -1}
					data-section={position.section}
					data-index={position.index}
					onClick={() => onChoose(name)}
					onKeyDown={(event) => onKeyDown(event, position)}
					className={cn(
						'flex size-7 items-center justify-center rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
						selected && 'bg-primary text-primary-foreground hover:bg-primary',
					)}
				>
					<Icon className="size-4" />
				</button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	)
}
