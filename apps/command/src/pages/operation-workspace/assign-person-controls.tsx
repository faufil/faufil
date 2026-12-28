import { UserPlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'

import { AssignPicker, type AssignPickerHandler, ROW_EVENT_GUARD } from './assign-picker'

// The « Affecter » entries. Each opens the same searchable list.

// Edit mode: an icon on line 1 of a Moyen card, always visible (reachable by touch).
export function AssignPersonButton({
	handler,
	assetName,
	disabled,
}: {
	handler: AssignPickerHandler
	assetName: string
	disabled: boolean
}) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<AssignPicker
			open={open}
			onOpenChange={setOpen}
			handler={handler}
			label={t('workspace.equipes.assignPerson')}
			emptyLabel={t('workspace.equipes.assignEmpty')}
		>
			<Button
				variant="ghost"
				size="icon-xs"
				className="shrink-0 text-muted-foreground"
				aria-label={t('workspace.equipes.assignPersonTo', { name: assetName })}
				title={t('workspace.equipes.assignPerson')}
				disabled={disabled}
				{...ROW_EVENT_GUARD}
			>
				<UserPlus />
			</Button>
		</AssignPicker>
	)
}

// Outside edit mode: an entry of the Moyen's « … » menu. The list opens where the menu
// was, and focus goes back to « … » when it closes.
export function useAssignPersonFromMenu(handler: AssignPickerHandler | null | undefined) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	const anchorRef = useRef<HTMLButtonElement>(null)
	const opening = useRef(false)
	if (!handler) return { anchorRef, menuItem: null, picker: null, onMenuCloseAutoFocus: undefined }
	return {
		anchorRef,
		menuItem: (
			<DropdownMenuItem
				onSelect={() => {
					opening.current = true
					setOpen(true)
				}}
				className="whitespace-nowrap"
			>
				<UserPlus />
				{t('workspace.equipes.assignPerson')}
			</DropdownMenuItem>
		),
		// The closing menu would otherwise pull focus back to « … », out of the list.
		onMenuCloseAutoFocus: (event: Event) => {
			if (!opening.current) return
			opening.current = false
			event.preventDefault()
		},
		picker: (
			<AssignPicker
				open={open}
				onOpenChange={setOpen}
				handler={handler}
				anchorRef={anchorRef}
				label={t('workspace.equipes.assignPerson')}
				emptyLabel={t('workspace.equipes.assignEmpty')}
			/>
		),
	}
}

function neighbourAssignButton(button: HTMLElement | null): HTMLElement | null {
	const row = button?.closest('[data-testid="pool-member-row"]')
	const neighbour = row?.nextElementSibling ?? row?.previousElementSibling
	return neighbour?.querySelector<HTMLElement>('button') ?? null
}

// A row of « Membres non affectés »: a visible button, beside the drag.
export function AssignMemberButton({
	handler,
	memberName,
}: {
	handler: AssignPickerHandler
	memberName: string
}) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	const buttonRef = useRef<HTMLButtonElement>(null)
	// A choice takes the person out of the pool, so this row and its button go: focus
	// moves to the next row's « Affecter » (or the previous one) instead of the page.
	const afterPick = useRef<HTMLElement | null>(null)
	return (
		<AssignPicker
			open={open}
			onOpenChange={(next) => {
				if (next) afterPick.current = null
				setOpen(next)
			}}
			handler={{
				sections: handler.sections,
				onPick: (value) => {
					afterPick.current = neighbourAssignButton(buttonRef.current)
					handler.onPick(value)
				},
			}}
			returnFocus={() => afterPick.current}
			label={t('workspace.equipes.assign')}
		>
			<Button
				ref={buttonRef}
				variant="outline"
				size="xs"
				className="shrink-0"
				aria-label={t('workspace.equipes.assignMember', { name: memberName })}
				{...ROW_EVENT_GUARD}
			>
				{t('workspace.equipes.assign')}
			</Button>
		</AssignPicker>
	)
}
