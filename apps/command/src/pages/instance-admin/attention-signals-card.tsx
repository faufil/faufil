import { formatAgeSince } from '@faufil/i18n'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { RouterOutputs } from '@/lib/trpc'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

type AttentionSignal = RouterOutputs['instanceAdmin']['listAttentionSignals'][number]
type Severity = AttentionSignal['severity']

// The same 30 s cadence as the rest of the Vue d'ensemble (§8).
const ATTENTION_SIGNALS_REFRESH_INTERVAL_MS = 30_000

const SEVERITY_DOT_CLASS: Record<Severity, string> = {
	high: 'bg-destructive',
	medium: 'bg-warning',
	low: 'bg-warm-300',
}

// The number first, then the title, the detail and the button (mockup 01-main). A grid keeps
// every detail in one column whatever the title's length. The server row has no number: its
// count is of resources, not of things to handle.
function SignalRow({
	severity,
	count,
	title,
	detail,
	action,
}: {
	severity: Severity
	count?: number
	title: string
	detail: string
	action: ReactNode
}) {
	return (
		<li className="grid grid-cols-[8px_2.5rem_minmax(0,22rem)_1fr_auto] items-center gap-4 px-5 py-3">
			<span className={cn('size-2 rounded-full', SEVERITY_DOT_CLASS[severity])} aria-hidden />
			<span className="text-lg font-semibold tabular-nums">{count}</span>
			<span className="truncate font-medium">{title}</span>
			<span className="truncate text-sm text-muted-foreground">{detail}</span>
			{action}
		</li>
	)
}

// One branch per closed-list signal kind — the discriminated union
// keeps each branch's own fields (mostRecentInvite, operations…) narrowed without
// casts. Destination links reuse existing routes verbatim (the spec's own
// table): none of these is a new screen.
function AttentionSignalRow({ signal }: { signal: AttentionSignal }) {
	const { t, i18n } = useTranslation()

	switch (signal.kind) {
		case 'silentTrackers': {
			const operationsText = signal.operations
				.map((op) => `${op.operationName} (${op.count})`)
				.join(', ')
			const detail = signal.oldestSilenceSince
				? t('instanceAdmin.overview.attentionSignals.silentTrackers.detailSince', {
						operations: operationsText,
						age: formatAgeSince(t, new Date(signal.oldestSilenceSince)),
					})
				: t('instanceAdmin.overview.attentionSignals.silentTrackers.detailNever', {
						operations: operationsText,
					})
			return (
				<SignalRow
					severity={signal.severity}
					count={signal.count}
					title={t('instanceAdmin.overview.attentionSignals.silentTrackers.title', {
						count: signal.count,
					})}
					detail={detail}
					action={
						<Button asChild variant="outline" size="sm">
							<Link to="/instance-admin/field-supervision">
								{t('instanceAdmin.overview.attentionSignals.silentTrackers.action')}
							</Link>
						</Button>
					}
				/>
			)
		}
		case 'expiredOrgInvites': {
			const dates = signal.issuedAt.map((date) => new Date(date).toLocaleDateString(i18n.language))
			return (
				<SignalRow
					severity={signal.severity}
					count={signal.count}
					title={t('instanceAdmin.overview.attentionSignals.expiredOrgInvites.title', {
						count: signal.count,
					})}
					detail={t('instanceAdmin.overview.attentionSignals.expiredOrgInvites.detail', {
						dates: dates.join(', '),
					})}
					action={
						<Button asChild variant="outline" size="sm">
							<Link
								to="/instance-admin/organizations/invitations"
								search={{
									create: true,
									email: signal.mostRecentInvite.email,
									tier: signal.mostRecentInvite.tier,
								}}
							>
								{t('instanceAdmin.overview.attentionSignals.expiredOrgInvites.action')}
							</Link>
						</Button>
					}
				/>
			)
		}
		case 'untreatedFeedback': {
			return (
				<SignalRow
					severity={signal.severity}
					count={signal.count}
					title={t('instanceAdmin.overview.attentionSignals.untreatedFeedback.title', {
						count: signal.count,
					})}
					detail={t('instanceAdmin.overview.attentionSignals.untreatedFeedback.detail', {
						count: signal.bugCount,
						age: formatAgeSince(t, new Date(signal.oldestSince)),
					})}
					action={
						<Button asChild variant="outline" size="sm">
							<Link to="/instance-admin/journal/feedback">
								{t('instanceAdmin.overview.attentionSignals.untreatedFeedback.action')}
							</Link>
						</Button>
					}
				/>
			)
		}
		case 'orgsWithoutOperation': {
			// No "annuaire des Organisations" exists yet — every N routes to
			// the first Organization's fiche (the rule: "si N > 1, l'annuaire
			// […] une fois livré, sinon la première fiche").
			const [first] = signal.organizations
			const detail = signal.organizations
				.map((org) => `${org.name} (${org.memberCount})`)
				.join(', ')
			return (
				<SignalRow
					severity={signal.severity}
					count={signal.count}
					title={t('instanceAdmin.overview.attentionSignals.orgsWithoutOperation.title', {
						count: signal.count,
					})}
					detail={detail}
					action={
						first ? (
							<Button asChild variant="outline" size="sm">
								<Link
									to="/instance-admin/organizations/$organizationId"
									params={{ organizationId: first.id }}
								>
									{t('instanceAdmin.overview.attentionSignals.orgsWithoutOperation.action')}
								</Link>
							</Button>
						) : null
					}
				/>
			)
		}
		case 'serverLoad': {
			const detail = signal.resources
				.map((r) =>
					t(`instanceAdmin.overview.attentionSignals.serverLoad.resources.${r.resource}`, {
						percent: Math.round(r.percent),
					}),
				)
				.join(', ')
			return (
				<SignalRow
					severity={signal.severity}
					title={t(
						signal.severity === 'high'
							? 'instanceAdmin.overview.attentionSignals.serverLoad.title_alert'
							: 'instanceAdmin.overview.attentionSignals.serverLoad.title',
					)}
					detail={detail}
					action={
						<Button asChild variant="outline" size="sm">
							<Link to="/instance-admin/server">
								{t('instanceAdmin.overview.attentionSignals.serverLoad.action')}
							</Link>
						</Button>
					}
				/>
			)
		}
		case 'inactiveUsers': {
			return (
				<SignalRow
					severity={signal.severity}
					count={signal.count}
					title={t('instanceAdmin.overview.attentionSignals.inactiveUsers.title', {
						count: signal.count,
					})}
					detail={t('instanceAdmin.overview.attentionSignals.inactiveUsers.detail')}
					action={
						<Button asChild variant="outline" size="sm">
							<Link to="/instance-admin/users" search={{ view: 'absent' }}>
								{t('instanceAdmin.overview.attentionSignals.inactiveUsers.action')}
							</Link>
						</Button>
					}
				/>
			)
		}
	}
}

// « À traiter », first block of the Vue d'ensemble. Nothing to handle: one sentence.
export function AttentionSignalsCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: signals, isLoading } = useQuery(
		trpc.instanceAdmin.listAttentionSignals.queryOptions(undefined, {
			refetchInterval: ATTENTION_SIGNALS_REFRESH_INTERVAL_MS,
		}),
	)
	const key = 'instanceAdmin.overview.attentionSignals'
	const priorityCount = signals?.filter((signal) => signal.severity === 'high').length ?? 0

	return (
		<section data-testid="attention-signals-card" className="flex flex-col gap-3">
			<div className="flex items-baseline gap-3">
				<h2 className="text-lg font-semibold">{t(`${key}.title`)}</h2>
				{signals && signals.length > 0 && (
					<span className="text-sm text-muted-foreground">
						{priorityCount > 0
							? t(`${key}.summaryUrgent`, { total: signals.length, count: priorityCount })
							: t(`${key}.summary`, { total: signals.length })}
					</span>
				)}
			</div>
			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : !signals || signals.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.empty`)}</p>
			) : (
				<Card className="py-0">
					<ul className="flex flex-col divide-y">
						{signals.map((signal) => (
							<AttentionSignalRow key={signal.kind} signal={signal} />
						))}
					</ul>
				</Card>
			)}
		</section>
	)
}
