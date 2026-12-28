import { Search } from 'lucide-react'
import { type ClipboardEvent, type KeyboardEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { AddPeopleRow } from './add-people-row'
import { type ParsedQuery, normalizePastedText } from './parse-query'
import type { PersonRow, RowSection } from './person-rows'

// A line does not move while the pointer or the focus is in the list.
function useStableOrder(sections: RowSection[], frozen: boolean): RowSection[] {
	const order = useRef(new Map<string, number>())
	if (!frozen) {
		order.current = new Map(
			sections.flatMap((section) => section.rows).map((row, index) => [row.key, index]),
		)
		return sections
	}
	const rank = (row: PersonRow) => order.current.get(row.key) ?? Number.MAX_SAFE_INTEGER
	return sections.map((section) => ({
		...section,
		rows: [...section.rows].sort((a, b) => rank(a) - rank(b)),
	}))
}

export interface AddAll {
	count: number
	roleLabel: string | null
	onConfirm: () => void
}

// (captures 08, 09, 11 to 13) — the field and the lines under it.
export function AddPeopleList({
	query,
	parsed,
	sections,
	organizationName,
	addAll,
	onQueryChange,
	onEnter,
	onAction,
	onCancel,
}: {
	query: string
	parsed: ParsedQuery
	sections: RowSection[]
	organizationName: string | null
	addAll: AddAll | null
	onQueryChange: (value: string) => void
	onEnter: () => void
	onAction: (row: PersonRow) => void
	onCancel: (row: PersonRow) => void
}) {
	const { t } = useTranslation()
	const [frozen, setFrozen] = useState(false)
	const [confirmingAll, setConfirmingAll] = useState(false)
	const stable = useStableOrder(sections, frozen)
	// The one line Enter acts on gets the primary button, as the window's own Enter does.
	const actionable = stable
		.flatMap((section) => section.rows)
		.filter((row) => row.action && !row.pending)
	const primaryKey =
		parsed.mode !== 'empty' && actionable.length === 1 ? actionable[0]?.key : undefined
	const rowCount = sections.reduce((total, section) => total + section.rows.length, 0)

	function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
		const text = event.clipboardData.getData('text')
		if (!/[\r\n\t]/.test(text)) return
		event.preventDefault()
		const input = event.currentTarget
		const start = input.selectionStart ?? query.length
		const end = input.selectionEnd ?? query.length
		const before = query.slice(0, start)
		const separator = before.trim() === '' || /[,;]\s*$/.test(before) ? '' : ', '
		onQueryChange(`${before}${separator}${normalizePastedText(text)}${query.slice(end)}`)
	}

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		// Enter while composing (accents, Asian keyboards) belongs to the composition.
		if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
		event.preventDefault()
		onEnter()
	}

	function sectionTitle(section: RowSection): string | null {
		if (section.key === 'organization') {
			return organizationName
				? t('workspace.addPeople.inOrganization', { organization: organizationName })
				: null
		}
		return section.key === 'invitations' ? t('workspace.addPeople.pendingInvitations') : null
	}

	return (
		<>
			<div className="relative px-5 pb-2">
				<Search className="pointer-events-none absolute top-1/2 left-8 size-4 -translate-y-1/2 text-muted-foreground" />
				<Input
					autoFocus
					className="h-10 pl-9"
					value={query}
					placeholder={t('workspace.addPeople.placeholder')}
					aria-label={t('workspace.addPeople.placeholder')}
					onChange={(event) => {
						setConfirmingAll(false)
						onQueryChange(event.target.value)
					}}
					onPaste={handlePaste}
					onKeyDown={handleKeyDown}
				/>
			</div>
			{parsed.mode === 'addresses' && (parsed.ignoredCount > 0 || parsed.tooMany) && (
				<output className="block px-5 text-xs text-muted-foreground">
					{parsed.tooMany
						? t('workspace.addPeople.tooMany')
						: t('workspace.addPeople.ignored', { count: parsed.ignoredCount })}
				</output>
			)}
			<div
				className="min-h-0 flex-1 overflow-y-auto px-5"
				onPointerEnter={() => setFrozen(true)}
				onPointerLeave={() => setFrozen(false)}
				onFocus={() => setFrozen(true)}
				onBlur={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget)) setFrozen(false)
				}}
			>
				{parsed.mode === 'name' && rowCount === 0 && (
					<div className="py-3 text-sm">
						<p className="font-medium">
							{t('workspace.addPeople.noMatch', { query: parsed.text })}
						</p>
						<p className="text-muted-foreground">{t('workspace.addPeople.noMatchHint')}</p>
					</div>
				)}
				{stable.map((section) => {
					const title = sectionTitle(section)
					if (section.rows.length === 0 || (section.key === 'organization' && !title)) return null
					return (
						<section key={section.key} className="pt-2" aria-label={title ?? undefined}>
							{title && (
								<div className="flex items-center justify-between py-1">
									<h3 className="text-xs font-medium text-muted-foreground uppercase">{title}</h3>
									{section.key === 'organization' && addAll && (
										<Button
											size="xs"
											variant={confirmingAll ? 'default' : 'link'}
											onClick={() => {
												if (!confirmingAll) return setConfirmingAll(true)
												setConfirmingAll(false)
												addAll.onConfirm()
											}}
										>
											{confirmingAll
												? addAll.roleLabel
													? t('workspace.addPeople.confirmAllWithRole', {
															count: addAll.count,
															role: addAll.roleLabel,
														})
													: t('workspace.addPeople.confirmAll', { count: addAll.count })
												: t('workspace.addPeople.addAll', { count: addAll.count })}
										</Button>
									)}
								</div>
							)}
							<ul>
								{section.rows.map((row) => (
									<AddPeopleRow
										key={row.key}
										row={row}
										primary={row.key === primaryKey}
										organizationName={organizationName}
										onAction={onAction}
										onCancel={onCancel}
									/>
								))}
							</ul>
						</section>
					)
				})}
			</div>
		</>
	)
}
