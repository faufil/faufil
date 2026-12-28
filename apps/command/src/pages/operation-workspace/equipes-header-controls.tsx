import {
	AlignJustify,
	ChevronsDownUp,
	ChevronsUpDown,
	CircleHelp,
	Ellipsis,
	ListFilter,
} from 'lucide-react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { type Ref, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HelpPopoverContent } from '@/components/ui/help-popover-content'
import { Popover } from '@/components/ui/popover'
import { HELP_LEARN_MORE_URL } from '@/lib/docs-links'
import { cn } from '@/lib/utils'

// « Filtres » shows or hides the filter zone. An active filter
// keeps its green border and count while the zone is hidden, so a shorter list never
// looks like missing Moyens.
export function FiltersButton({
	open,
	activeCount,
	compact,
	onToggle,
	buttonRef,
}: {
	open: boolean
	activeCount: number
	compact: boolean
	onToggle: () => void
	buttonRef?: Ref<HTMLButtonElement>
}) {
	const { t } = useTranslation()
	return (
		<Button
			ref={buttonRef}
			// `outline` already tints itself while `aria-expanded`.
			variant="outline"
			size={compact ? 'xs' : 'sm'}
			className={cn(
				'relative dark:aria-expanded:bg-input/80',
				activeCount > 0 && 'border-primary dark:border-primary',
			)}
			aria-expanded={open}
			aria-label={
				activeCount > 0
					? t('workspace.equipes.filtersActive', { count: activeCount })
					: t('workspace.equipes.filters')
			}
			onClick={onToggle}
		>
			<ListFilter />
			{t('workspace.equipes.filters')}
			{activeCount > 0 && (
				<span
					aria-hidden="true"
					data-testid="filters-count"
					className="absolute -top-2 -right-2 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground"
				>
					{activeCount}
				</span>
			)}
		</Button>
	)
}

// « ⋯ » gathers what used to be two icon buttons and the « ? »:
// expand or collapse the crews, compact or detailed view, help on positions. The help
// opens the same popover the « ? » did, anchored on « ⋯ » once the menu has closed.
export function DisplayMenu({
	compact,
	showExpand,
	allExpanded,
	onToggleExpand,
	onToggleCompact,
}: {
	compact: boolean
	// Absent in compact view (no crew is shown) and without any Moyen.
	showExpand: boolean
	allExpanded: boolean
	onToggleExpand: () => void
	onToggleCompact: () => void
}) {
	const { t } = useTranslation()
	const [helpOpen, setHelpOpen] = useState(false)
	// The menu hands focus back to « ⋯ » as it closes; the help waits for that, or the
	// two would fight over focus and the popover would close at once.
	const helpRequested = useRef(false)

	return (
		<Popover open={helpOpen} onOpenChange={setHelpOpen}>
			<DropdownMenu>
				<PopoverPrimitive.Anchor asChild>
					<DropdownMenuTrigger asChild>
						<Button
							variant="outline"
							size={compact ? 'icon-xs' : 'icon-sm'}
							aria-label={t('workspace.equipes.displayMenu')}
						>
							<Ellipsis />
						</Button>
					</DropdownMenuTrigger>
				</PopoverPrimitive.Anchor>
				<DropdownMenuContent
					align="end"
					className="w-auto"
					onCloseAutoFocus={(event) => {
						if (!helpRequested.current) return
						helpRequested.current = false
						event.preventDefault()
						setHelpOpen(true)
					}}
				>
					{showExpand && (
						<DropdownMenuItem onSelect={onToggleExpand}>
							{allExpanded ? <ChevronsDownUp /> : <ChevronsUpDown />}
							{t(`workspace.equipes.${allExpanded ? 'collapseAll' : 'expandAll'}`)}
						</DropdownMenuItem>
					)}
					<DropdownMenuItem onSelect={onToggleCompact}>
						<AlignJustify />
						{t(`workspace.compact.${compact ? 'showDetailed' : 'showCompact'}`)}
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						onSelect={() => {
							helpRequested.current = true
						}}
					>
						<CircleHelp />
						{t('workspace.equipes.positionsHelp')}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<HelpPopoverContent
				title={t('glossary.fraicheur.term')}
				body={t('glossary.fraicheur.body')}
				learnMoreHref={HELP_LEARN_MORE_URL.fraicheur}
			/>
		</Popover>
	)
}
