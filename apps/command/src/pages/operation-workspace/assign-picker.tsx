import { Popover as PopoverPrimitive } from 'radix-ui'
import {
	type KeyboardEvent,
	type ReactNode,
	type RefObject,
	type SyntheticEvent,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

import { type PickerSection, filterPickerSections } from './assign-picker-options'

// What an « Affecter » entry needs: the list (built on opening, not on every
// render of every row) and what to do with the choice.
export interface AssignPickerHandler {
	sections: () => PickerSection[]
	onPick: (value: string) => void
}

// The picker sits in a Moyen card or a pool row, both of which react to bubbling
// events (selection on click, dnd-kit on pointer and key down). Its content is
// portalled, but React still bubbles through it.
export function stopRowEvent(event: SyntheticEvent) {
	event.stopPropagation()
}

export const ROW_EVENT_GUARD = {
	onClick: stopRowEvent,
	onPointerDown: stopRowEvent,
	onKeyDown: stopRowEvent,
}

// One searchable list for both « Affecter » entries. Focus stays in the search
// field; ↑/↓ move, Entrée picks, Échap closes (Radix), and focus goes back to the
// control that opened it. One choice closes the list.
export function AssignPicker({
	open,
	onOpenChange,
	handler,
	children,
	anchorRef,
	returnFocus,
	label,
	emptyLabel,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	handler: AssignPickerHandler
	// The trigger button, or nothing when `anchorRef` places the list (opened from a menu).
	children?: ReactNode
	anchorRef?: RefObject<HTMLElement | null>
	// Where focus goes on closing, when not the trigger (it may be gone after a choice).
	returnFocus?: () => HTMLElement | null | undefined
	label: string
	// Shown when nobody (no Moyen) is left to offer; the sticky entry does not count.
	emptyLabel?: string
}) {
	// One body per opening: the closing animation keeps the content mounted, and a quick
	// reopen would otherwise show the previous list.
	const [opening, setOpening] = useState({ open, count: 0 })
	if (opening.open !== open) setOpening({ open, count: opening.count + (open ? 1 : 0) })
	// A click elsewhere keeps focus where it landed, as Radix does for its own trigger.
	const interactedOutside = useRef(false)
	const focusTarget = () => returnFocus?.() ?? anchorRef?.current
	return (
		<PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
			{children ? (
				<PopoverPrimitive.Trigger asChild>{children}</PopoverPrimitive.Trigger>
			) : (
				anchorRef && <PopoverPrimitive.Anchor virtualRef={anchorRef as RefObject<HTMLElement>} />
			)}
			<PopoverContent
				align="end"
				className="w-64 p-1.5"
				data-testid="assign-picker"
				onInteractOutside={() => {
					interactedOutside.current = true
				}}
				onOpenAutoFocus={() => {
					interactedOutside.current = false
				}}
				onCloseAutoFocus={(event) => {
					const target = focusTarget()
					if (!target) return
					event.preventDefault()
					if (!interactedOutside.current) target.focus()
				}}
				{...ROW_EVENT_GUARD}
			>
				<PickerBody
					key={opening.count}
					handler={handler}
					label={label}
					emptyLabel={emptyLabel}
					onPicked={() => onOpenChange(false)}
				/>
			</PopoverContent>
		</PopoverPrimitive.Root>
	)
}

function PickerBody({
	handler,
	label,
	emptyLabel,
	onPicked,
}: {
	handler: AssignPickerHandler
	label: string
	emptyLabel?: string
	onPicked: () => void
}) {
	const { t } = useTranslation()
	const listboxId = useId()
	const [query, setQuery] = useState('')
	const [activeIndex, setActiveIndex] = useState(0)
	// Built once per opening: a realtime refresh must not reshuffle the list under the cursor.
	// biome-ignore lint/correctness/useExhaustiveDependencies: snapshot on open, on purpose
	const allSections = useMemo(() => handler.sections(), [])
	const sections = filterPickerSections(allSections, query)
	const options = sections.flatMap((section) => section.options)
	// « Personne à affecter » says nobody is left, not that the search matched nobody.
	const hasPeople = allSections.some((section) => !section.sticky)
	const active = options[Math.min(activeIndex, options.length - 1)]
	const optionId = (value: string) => `${listboxId}-${value}`

	useEffect(() => {
		if (!active) return
		document.getElementById(optionId(active.value))?.scrollIntoView?.({ block: 'nearest' })
	})

	function pick(value: string) {
		onPicked()
		handler.onPick(value)
	}

	function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault()
			if (options.length === 0) return
			const step = event.key === 'ArrowDown' ? 1 : -1
			const current = Math.min(activeIndex, options.length - 1)
			setActiveIndex((current + step + options.length) % options.length)
		} else if (event.key === 'Enter' && active) {
			event.preventDefault()
			pick(active.value)
		}
	}

	return (
		<>
			<input
				role="combobox"
				aria-label={label}
				aria-expanded
				aria-controls={listboxId}
				aria-activedescendant={active ? optionId(active.value) : undefined}
				aria-autocomplete="list"
				placeholder={t('workspace.equipes.assignSearch')}
				value={query}
				onChange={(event) => {
					setQuery(event.target.value)
					setActiveIndex(0)
				}}
				onKeyDown={onKeyDown}
				className="mb-1 h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
			/>
			{!hasPeople && emptyLabel && (
				<p className="px-2 py-1.5 text-sm text-muted-foreground">{emptyLabel}</p>
			)}
			<div
				id={listboxId}
				// biome-ignore lint/a11y/useSemanticElements: a combobox popup with section headings is not a native <select>.
				role="listbox"
				tabIndex={-1}
				aria-label={label}
				className="max-h-72 overflow-y-auto"
			>
				{sections.map((section) => (
					<div key={section.key} className={cn(section.sticky && 'mt-1 border-t pt-1')}>
						{section.title && (
							<div className="px-2 pt-1.5 pb-0.5 text-xs font-medium text-muted-foreground uppercase">
								{section.title}
							</div>
						)}
						{section.options.map((option) => (
							<div
								key={option.value}
								id={optionId(option.value)}
								// biome-ignore lint/a11y/useSemanticElements: an option with a detail line is not a native <option>.
								role="option"
								tabIndex={-1}
								aria-selected={option === active}
								onMouseMove={() => setActiveIndex(options.indexOf(option))}
							>
								<button
									type="button"
									tabIndex={-1}
									// Keeps focus in the search field, which carries the keyboard.
									onMouseDown={(event) => event.preventDefault()}
									onClick={() => pick(option.value)}
									className={cn(
										'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm',
										option === active && 'bg-accent text-accent-foreground',
									)}
								>
									<span className="min-w-0 flex-1 truncate">{option.label}</span>
									{option.detail && (
										<span className="shrink-0 text-xs text-muted-foreground">{option.detail}</span>
									)}
								</button>
							</div>
						))}
					</div>
				))}
			</div>
		</>
	)
}
