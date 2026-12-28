import type { FeedbackKind } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Bug, Lightbulb, MessageSquare } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useTRPC } from '@/lib/trpc'

import { GREEN, NEUTRAL, RED, formatAgo } from './admin-pills'

const key = 'instanceAdmin.feedback'
const KIND_CLASS: Record<FeedbackKind, string> = { bug: RED, idea: GREEN, other: NEUTRAL }
const KIND_ICON = { bug: Bug, idea: Lightbulb, other: MessageSquare } as const

// « Android 14 »: the platform and its version, as the list and the detail show them.
export function platformLine(
	t: (key: string) => string,
	item: { platform: string | null; osVersion: string | null },
) {
	return [item.platform && t(`${key}.platform.${item.platform}`), item.osVersion]
		.filter(Boolean)
		.join(' ')
}

export function FeedbackKindBadge({ kind }: { kind: FeedbackKind }) {
	const { t } = useTranslation()
	const Icon = KIND_ICON[kind]
	return (
		<Badge variant="outline" className={KIND_CLASS[kind]}>
			<Icon aria-hidden className="size-3" />
			{t(`${key}.kind.${kind}`)}
		</Badge>
	)
}

// (mockup admin-09) — the report chosen in the Retours list: its text, its context, the
// diagnostic log, the GitHub issue it is linked to, and « Archiver ».
export function FeedbackDetail({ id }: { id: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { data: item } = useQuery(trpc.feedback.get.queryOptions({ id }))

	const [issueInput, setIssueInput] = useState('')
	// Reset to the chosen report's own number whenever another one opens: stamping without
	// editing must keep the number, and a value must not carry over between reports.
	// biome-ignore lint/correctness/useExhaustiveDependencies: keyed on item?.id too, two reports can share a number
	useEffect(() => {
		setIssueInput(item?.githubIssueNumber != null ? String(item.githubIssueNumber) : '')
	}, [item?.id, item?.githubIssueNumber])

	const invalidate = () => {
		queryClient.invalidateQueries({ queryKey: trpc.feedback.list.queryKey() })
		queryClient.invalidateQueries({ queryKey: trpc.feedback.get.queryKey({ id }) })
	}
	const setStatus = useMutation(trpc.feedback.setStatus.mutationOptions({ onSuccess: invalidate }))
	const setIssue = useMutation(
		trpc.feedback.setGithubIssueNumber.mutationOptions({ onSuccess: invalidate }),
	)
	if (!item) return null

	const archived = item.status === 'archived'
	const device = [item.deviceModel, platformLine(t, item)].filter(Boolean).join(', ')
	const issue = issueInput.trim()
	const issueValid = issue === '' || /^[1-9]\d*$/.test(issue)
	return (
		<Card className="flex flex-col gap-4 p-5 text-sm" data-testid="feedback-detail">
			<div className="flex items-center gap-2">
				<FeedbackKindBadge kind={item.kind} />
				<span className="text-xs text-muted-foreground">{formatAgo(t, item.createdAt)}</span>
			</div>
			<p className="whitespace-pre-wrap text-base">{item.body}</p>

			<dl className="flex flex-col divide-y border-y">
				<Ctx label={t(`${key}.ctx.submitter`)} value={item.submitterLabel} />
				<Ctx
					label={t(`${key}.ctx.appVersion`)}
					value={`${t(`${key}.app.${item.app}`)} ${item.appVersion}`}
				/>
				<Ctx label={t(`${key}.ctx.device`)} value={device} />
				<Ctx label={t(`${key}.ctx.route`)} value={item.route} />
				<Ctx label={t(`${key}.ctx.operation`)} value={item.operationLabel} />
				<Ctx label={t(`${key}.ctx.organization`)} value={item.organizationLabel} />
				<Ctx label={t(`${key}.ctx.trackerKind`)} value={item.trackerKind} />
				<Ctx label={t(`${key}.ctx.deviceId`)} value={item.deviceId} />
				<Ctx label={t(`${key}.ctx.userAgent`)} value={item.userAgent} />
				<Ctx label={t(`${key}.ctx.locale`)} value={item.locale} />
			</dl>

			{item.diagnosticLog && (
				<details>
					<summary className="w-fit cursor-pointer text-primary underline">
						{t(`${key}.diagnosticLog`)}
					</summary>
					<pre className="mt-2 max-h-56 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-xs">
						{item.diagnosticLog}
					</pre>
				</details>
			)}

			<div className="flex flex-wrap items-center gap-2 border-t pt-4">
				<Input
					type="number"
					className="w-36"
					aria-label={t(`${key}.githubIssuePlaceholder`)}
					placeholder={t(`${key}.githubIssuePlaceholder`)}
					value={issueInput}
					onChange={(e) => setIssueInput(e.target.value)}
				/>
				<Button
					variant="outline"
					disabled={setIssue.isPending || !issueValid}
					onClick={() =>
						setIssue.mutate({
							id: item.id,
							githubIssueNumber: issue ? Number(issue) : null,
						})
					}
				>
					{t(`${key}.stampIssue`)}
				</Button>
				<Button
					className="ml-auto"
					variant={archived ? 'outline' : 'default'}
					disabled={setStatus.isPending}
					onClick={() => setStatus.mutate({ id: item.id, status: archived ? 'new' : 'archived' })}
				>
					{archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
					{t(archived ? `${key}.unarchive` : `${key}.archive`)}
				</Button>
			</div>
		</Card>
	)
}

function Ctx({ label, value }: { label: string; value: string | null }) {
	if (!value) return null
	return (
		<div className="grid grid-cols-[8rem_1fr] gap-3 py-2">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="truncate">{value}</dd>
		</div>
	)
}
