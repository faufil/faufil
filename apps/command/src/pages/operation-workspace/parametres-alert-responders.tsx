import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PersonAvatar } from '@/components/person-avatar'
import { SavedIndicator, SettingError, useSettingSave } from '@/components/setting-row'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTRPC } from '@/lib/trpc'

import type { MemberRow } from './dialogs'

// Who can be picked: an Observateur cannot be designated (server-enforced too), nor someone
// already chosen. A search narrows the list by name, case and accents aside.
export function responderCandidates(members: MemberRow[], chosen: Set<string>, query: string) {
	const needle = normalize(query.trim())
	return members.filter(
		(member) =>
			member.role !== 'OBSERVER' &&
			!chosen.has(member.userId) &&
			normalize(member.userName).includes(needle),
	)
}

function normalize(text: string) {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
}

// The Responsables d'alerte, first on SOS et solo: the people chosen,
// « Ajouter » with a search, and a cross to take one off.
export function AlertRespondersCard({
	operationId,
	members,
	disabled,
}: {
	operationId: string
	members: MemberRow[]
	disabled: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const errorId = useId()
	const save = useSettingSave()
	const [open, setOpen] = useState(false)
	const [query, setQuery] = useState('')
	const addButton = useRef<HTMLButtonElement>(null)

	const respondersKey = trpc.operation.listAlertResponders.queryKey({ operationId })
	const { data: responders } = useQuery(
		trpc.operation.listAlertResponders.queryOptions({ operationId }),
	)
	const setResponders = useMutation(
		trpc.operation.setAlertResponders.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: (next) => queryClient.setQueryData(respondersKey, next),
		}),
	)
	const chosen = responders ?? []
	const chosenIds = new Set(chosen.map((responder) => responder.userId))
	const imageOf = new Map(members.map((member) => [member.userId, member.userImage]))
	const candidates = responderCandidates(members, chosenIds, query)

	// The list is written to the cache first, so a second change made before the server answers
	// starts from the first one instead of the stale list.
	function saveIds(userIds: string[]) {
		const nameOf = new Map(members.map((member) => [member.userId, member.userName]))
		for (const responder of chosen) nameOf.set(responder.userId, responder.name)
		queryClient.setQueryData(
			respondersKey,
			userIds.map((userId) => ({ userId, name: nameOf.get(userId) ?? '' })),
		)
		void save
			.run(() => setResponders.mutateAsync({ operationId, userIds }))
			.then((saved) => {
				if (!saved) void queryClient.invalidateQueries({ queryKey: respondersKey })
			})
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t('workspace.parametres.alerts.respondersTitle')}</CardTitle>
				<CardAction className="flex items-center gap-3">
					<SavedIndicator state={save.state} />
					{!disabled && (
						<Popover
							open={open}
							onOpenChange={(next) => {
								setOpen(next)
								if (!next) setQuery('')
							}}
						>
							<PopoverTrigger asChild>
								<Button
									ref={addButton}
									variant="outline"
									size="sm"
									aria-describedby={save.state.kind === 'error' ? errorId : undefined}
								>
									<Plus aria-hidden="true" />
									{t('workspace.parametres.alerts.respondersAdd')}
								</Button>
							</PopoverTrigger>
							<PopoverContent align="end" className="flex w-80 flex-col gap-2">
								<Input
									type="search"
									value={query}
									autoFocus
									aria-label={t('workspace.parametres.alerts.respondersSearch')}
									placeholder={t('workspace.parametres.alerts.respondersSearch')}
									onChange={(event) => setQuery(event.target.value)}
								/>
								{candidates.length === 0 ? (
									<div className="flex flex-col items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
										{query.trim()
											? t('workspace.parametres.alerts.respondersNoMatch', { query: query.trim() })
											: t('workspace.parametres.alerts.respondersNoOneLeft')}
										{query.trim() && (
											<Button variant="outline" size="sm" onClick={() => setQuery('')}>
												{t('workspace.parametres.alerts.respondersClearSearch')}
											</Button>
										)}
									</div>
								) : (
									<ul className="flex max-h-64 flex-col overflow-y-auto">
										{candidates.map((member) => (
											<li key={member.userId}>
												<button
													type="button"
													className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
													onClick={() => {
														setOpen(false)
														setQuery('')
														saveIds([...chosenIds, member.userId])
													}}
												>
													<PersonAvatar name={member.userName} image={member.userImage} size={24} />
													{member.userName}
												</button>
											</li>
										))}
									</ul>
								)}
							</PopoverContent>
						</Popover>
					)}
				</CardAction>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				{chosen.length > 0 && (
					<ul className="flex flex-wrap gap-2">
						{chosen.map((responder) => (
							<li
								key={responder.userId}
								className="flex items-center gap-2 rounded-full border py-1 pr-2 pl-1 text-sm"
							>
								<PersonAvatar
									name={responder.name}
									image={imageOf.get(responder.userId)}
									size={24}
								/>
								{responder.name}
								{!disabled && (
									<button
										type="button"
										aria-label={t('workspace.parametres.alerts.respondersRemove', {
											name: responder.name,
										})}
										className="rounded-full p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
										onClick={() => {
											// The chip goes away with its cross: the focus moves to « Ajouter ».
											addButton.current?.focus()
											saveIds([...chosenIds].filter((id) => id !== responder.userId))
										}}
									>
										<X className="size-3.5" aria-hidden="true" />
									</button>
								)}
							</li>
						))}
					</ul>
				)}
				<p className="text-sm text-muted-foreground">
					{chosen.length > 0
						? t('workspace.parametres.alerts.respondersDescription')
						: t('workspace.parametres.alerts.respondersNone')}
				</p>
				<SettingError id={errorId} state={save.state} />
			</CardContent>
		</Card>
	)
}
