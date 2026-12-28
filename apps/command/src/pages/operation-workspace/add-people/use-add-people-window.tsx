import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { AddPeopleWindow, type AddPeopleWindowProps } from './add-people-window'
import { useAddPeopleActions } from './use-add-people-actions'

type WindowData = Omit<
	AddPeopleWindowProps,
	'actions' | 'anchorRef' | 'onClose' | 'myMembership'
> & {
	myMembership: AddPeopleWindowProps['myMembership'] | null
	// Admin or Éditeur of the Operation, never an Observateur: the window is theirs.
	canManage: boolean
	isReadOnlyViewer: boolean
}

// The Pilotage panel's side of « Ajouter des personnes »: opened from the
// header's `user-plus` or from edit mode's « Ajouter un utilisateur », closed by
// Escape with the focus back on the button that opened it. A right withdrawn while
// it is open closes it with the usual message.
export function useAddPeopleWindow(data: WindowData) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	const anchorRef = useRef<HTMLDivElement>(null)
	const trigger = useRef<HTMLElement | null>(null)

	function close() {
		setOpen(false)
		trigger.current?.focus()
	}
	function forbid() {
		setOpen(false)
		toast.error(t('common.insufficientRole'))
	}
	const actions = useAddPeopleActions({ operationId: data.operationId, onForbidden: forbid })
	const available = data.canManage && !data.isReadOnlyViewer && data.myMembership !== null

	// biome-ignore lint/correctness/useExhaustiveDependencies: only the loss of the right matters.
	useEffect(() => {
		if (open && !available) forbid()
	}, [available])

	const { canManage: _manage, isReadOnlyViewer: _readOnly, myMembership, ...rest } = data
	const openFrom = (from: HTMLElement) => {
		trigger.current = from
		setOpen(true)
	}
	return {
		anchorRef,
		available,
		// The header's button and edit mode's « Ajouter un utilisateur », or none.
		trigger: available ? { open, onOpen: openFrom } : null,
		openFrom: available ? openFrom : null,
		element:
			open && myMembership ? (
				<AddPeopleWindow
					{...rest}
					myMembership={myMembership}
					actions={actions}
					anchorRef={anchorRef}
					onClose={close}
				/>
			) : null,
	}
}
