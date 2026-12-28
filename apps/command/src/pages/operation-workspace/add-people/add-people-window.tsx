import type { OperationRole } from '@faufil/domain'
import { ArrowLeft, QrCode, X } from 'lucide-react'
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { NEW_TEMPORARY_ASSET } from '../assign-picker-options'
import type { AssetRow, MemberRow, ParticipatingOrganizationRow, TeamRow } from '../dialogs'
import { AddPeopleAssignView } from './add-people-assign-view'
import { BulkButton, OrganizationFields, RoleField } from './add-people-fields'
import { AddPeopleList } from './add-people-list'
import {
	ADD_PEOPLE_WIDTH,
	type AddPeoplePlacement,
	useWindowPlacement,
} from './add-people-placement'
import { AddPeopleQrView } from './add-people-qr-view'
import { assignableAssets, joinLinkChoice, temporaryAssetOrganization } from './add-people-rules'
import type { PersonRow } from './person-rows'
import type { AddPeopleActions, AddPeopleSettings } from './use-add-people-actions'
import { useAddPeopleModel } from './use-add-people-model'

const ROLES: OperationRole[] = ['ADMIN', 'EDITOR', 'MEMBER', 'ACTEUR', 'OBSERVER']

type View = { kind: 'list' } | { kind: 'assign'; row: PersonRow } | { kind: 'qr' }

export interface AddPeopleWindowProps {
	operationId: string
	owningOrganizationId: string
	myMembership: MemberRow
	isAdmin: boolean
	organizations: ParticipatingOrganizationRow[]
	members: MemberRow[]
	activeAssignments: { userId: string | null; assetId: string }[]
	assets: AssetRow[]
	teams: TeamRow[]
	hiddenAssetIds: ReadonlySet<string>
	actions: AddPeopleActions
	anchorRef: RefObject<HTMLElement | null>
	// Beside the panel by default; under the button in Paramètres > Participants.
	placement?: AddPeoplePlacement
	initialView?: 'list' | 'qr' // « Créer un QR code » opens on the QR code
	onClose: () => void
}

function viewTitle(view: View, t: (key: string, values?: Record<string, string>) => string) {
	if (view.kind === 'assign') return t('workspace.addPeople.assignTitle', { name: view.row.title })
	return t(view.kind === 'qr' ? 'workspace.addPeople.qr' : 'workspace.addPeople.title')
}

// « Ajouter des personnes »: one field, one line per person with
// what is possible for them, and the QR code. Role, box and Organization go back to
// their defaults at each opening (the window is mounted only while open).
export function AddPeopleWindow(props: AddPeopleWindowProps) {
	const { t } = useTranslation()
	const { isAdmin, organizations, actions, myMembership } = props
	const myOrganizationId = myMembership.organizationId
	const model = useAddPeopleModel({ ...props, query: actions.query, statuses: actions.statuses })
	const [view, setView] = useState<View>({ kind: props.initialView ?? 'list' })
	const [settings, setSettings] = useState<AddPeopleSettings>({
		role: 'MEMBER',
		organizationId: myOrganizationId ?? organizations[0]?.id ?? null,
		attachToOrganization: false,
	})
	const style = useWindowPlacement(props.anchorRef, props.placement ?? 'beside')
	const nameOf = (id: string | null) => organizations.find((o) => o.id === id)?.name ?? null
	const { parsed, bulk } = model
	const bulkCount = bulk.adds.length + bulk.invites.length
	const qrChoice = joinLinkChoice(settings)
	const showOrganizationChoice = isAdmin && organizations.length > 1
	const toList = () => setView({ kind: 'list' })
	const backRef = useRef<HTMLButtonElement>(null)
	useEffect(() => {
		if (view.kind !== 'list') backRef.current?.focus()
	}, [view.kind])

	function act(row: PersonRow) {
		if (row.action === 'assign') return setView({ kind: 'assign', row })
		const action = row.action === 'retry' ? row.retry : row.action
		if (action && action !== 'assign') void actions.perform(row, action, settings)
	}

	function runBulk() {
		const items = [...bulk.adds, ...bulk.invites].map((row) => ({
			row,
			action: row.action === 'add' ? ('add' as const) : ('invite' as const),
		}))
		void actions.performAll(items, settings)
	}

	// Enter does the main action: the list's button, or the single possible action.
	function handleEnter() {
		if (parsed.mode === 'empty' || (parsed.mode === 'addresses' && parsed.tooMany)) return
		if (parsed.mode === 'addresses' && bulkCount >= 2) return runBulk()
		const actionable = model.rows.filter((row) => row.action !== null && !row.pending)
		if (actionable.length === 1 && actionable[0]) act(actionable[0])
	}

	// Escape closes; in « Affecter » and « QR code ou lien », it goes back to the list.
	function goBackOrClose() {
		if (view.kind === 'list') props.onClose()
		else toList()
	}
	function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
		if (event.key !== 'Escape') return
		event.stopPropagation()
		goBackOrClose()
	}
	// A line's button can vanish once its action is done: Escape still works from the page.
	useEffect(() => {
		function onKeyDown(event: globalThis.KeyboardEvent) {
			if (event.key === 'Escape' && document.activeElement === document.body) goBackOrClose()
		}
		document.addEventListener('keydown', onKeyDown)
		return () => document.removeEventListener('keydown', onKeyDown)
	})

	function pickAsset(row: PersonRow, value: string) {
		const userId = row.userId ?? ''
		if (value !== NEW_TEMPORARY_ASSET) return actions.assignTo(userId, { assetId: value })
		const organizationId = temporaryAssetOrganization(props.members, userId, {
			isAdmin,
			myOrganizationId,
			fallbackOrganizationId: props.owningOrganizationId,
		})
		return actions.assignTo(userId, { organizationId })
	}

	const addAll =
		model.addAll.length >= 2
			? {
					count: model.addAll.length,
					roleLabel:
						settings.role === 'MEMBER' ? null : t(`operationMembers.role.${settings.role}`),
					onConfirm: () =>
						void actions.performAll(
							model.addAll.map((row) => ({ row, action: 'add' as const })),
							settings,
						),
				}
			: null

	return createPortal(
		<dialog
			open
			aria-labelledby="add-people-title"
			className="fixed z-40 m-0 flex flex-col overflow-hidden rounded-xl border bg-popover p-0 text-popover-foreground shadow-xl"
			style={{ width: ADD_PEOPLE_WIDTH, ...style }}
			onKeyDown={handleKeyDown}
		>
			<div className="flex items-center gap-2 px-5 pt-4 pb-3">
				{view.kind !== 'list' && (
					<Button
						ref={backRef}
						size="icon-sm"
						variant="ghost"
						aria-label={t('workspace.addPeople.back')}
						onClick={toList}
					>
						<ArrowLeft />
					</Button>
				)}
				<h2 id="add-people-title" className="mr-auto truncate text-base font-semibold">
					{viewTitle(view, t)}
				</h2>
				<Button
					size="icon-sm"
					variant="ghost"
					aria-label={t('common.close')}
					onClick={props.onClose}
				>
					<X />
				</Button>
			</div>
			<p className="sr-only" aria-live="polite">
				{actions.announcement}
			</p>

			{view.kind === 'assign' && (
				<AddPeopleAssignView
					teams={props.teams}
					assets={assignableAssets(props.assets, { isAdmin, myOrganizationId })}
					crewByAsset={model.crewByAsset}
					onPick={(value) => pickAsset(view.row, value)}
					onDone={toList}
				/>
			)}
			{view.kind === 'qr' && (
				<>
					<AddPeopleQrView
						operationId={props.operationId}
						operationName={model.operationName}
						choice={qrChoice}
						organizationName={nameOf(qrChoice.organizationId)}
					/>
					<div className="flex flex-col gap-3 border-t px-5 py-3">
						<RoleField
							value={qrChoice.role}
							roles={ROLES.filter((role) => role !== 'ADMIN')}
							onChange={(role) => setSettings({ ...settings, role })}
						/>
						{qrChoice.role !== 'OBSERVER' && (
							<OrganizationFields
								settings={settings}
								organizations={organizations}
								showChoice={showOrganizationChoice}
								onChange={setSettings}
							/>
						)}
					</div>
				</>
			)}
			{view.kind === 'list' && (
				<>
					<AddPeopleList
						query={actions.query}
						parsed={parsed}
						sections={model.sections}
						organizationName={nameOf(myOrganizationId)}
						addAll={addAll}
						onQueryChange={actions.setQuery}
						onEnter={handleEnter}
						onAction={act}
						onCancel={(row) => void actions.cancel(row)}
					/>
					<div className="flex flex-col gap-3 px-5 pt-3 pb-2 empty:hidden">
						{model.invitesSomeone && (
							<OrganizationFields
								settings={settings}
								organizations={organizations}
								showChoice={showOrganizationChoice}
								onChange={setSettings}
							/>
						)}
						{parsed.mode === 'addresses' && bulkCount >= 2 && (
							<BulkButton bulk={bulk} disabled={parsed.tooMany} onRun={runBulk} />
						)}
					</div>
					<div className="flex items-center gap-3 border-t px-5 py-3">
						<RoleField
							value={settings.role}
							roles={ROLES.filter((role) => role !== 'ADMIN' || isAdmin)}
							onChange={(role) => setSettings({ ...settings, role })}
						/>
						{!model.closed && (
							<Button
								variant="outline"
								className="ml-auto"
								onClick={() => {
									// A QR code is never Admin: the role becomes Membre, and stays so.
									if (settings.role === 'ADMIN') setSettings({ ...settings, role: 'MEMBER' })
									setView({ kind: 'qr' })
								}}
							>
								<QrCode />
								{t('workspace.addPeople.qr')}
							</Button>
						)}
					</div>
				</>
			)}
		</dialog>,
		document.body,
	)
}
