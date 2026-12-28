import { formatAgeSince } from '@faufil/i18n'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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

function SignalRow({
	severity,
	title,
	detail,
	action,
}: {
	severity: Severity
	title: string
	detail: string
	action: ReactNode
}) {
	return (
		// A grid, not a flex row: the mockup (01-a-traiter.png) aligns every row's
		// detail text in one consistent column, which a flex title+detail pair
		// can't do once titles vary in length.
		<li className="grid grid-cols-[12px_340px_1fr_auto] items-center gap-4 px-4 py-3">
			<span
				className={cn('h-2 w-2 shrink-0 rounded-full', SEVERITY_DOT_CLASS[severity])}
				aria-hidden
			/>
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

// The "À traiter" encart, first of the Vue d'ensemble
// (docs/design-refs/administration-d-instance/renders/01-a-traiter.png).
export function AttentionSignalsCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: signals, isLoading } = useQuery(
		trpc.instanceAdmin.listAttentionSignals.queryOptions(undefined, {
			refetchInterval: ATTENTION_SIGNALS_REFRESH_INTERVAL_MS,
		}),
	)
	const priorityCount = signals?.filter((signal) => signal.severity === 'high').length ?? 0

	return (
		<Card data-testid="attention-signals-card">
			<CardHeader className="flex flex-row items-baseline gap-3">
				<CardTitle>
					<h2>{t('instanceAdmin.overview.attentionSignals.title')}</h2>
				</CardTitle>
				{signals && signals.length > 0 && (
					<span className="text-sm text-muted-foreground">
						{priorityCount > 0
							? t('instanceAdmin.overview.attentionSignals.summaryUrgent', {
									total: signals.length,
									count: priorityCount,
								})
							: t('instanceAdmin.overview.attentionSignals.summary', { total: signals.length })}
					</span>
				)}
			</CardHeader>
			<CardContent className="px-0">
				{isLoading ? (
					<p className="px-4 text-sm text-muted-foreground">
						{t('instanceAdmin.overview.attentionSignals.loading')}
					</p>
				) : !signals || signals.length === 0 ? (
					<p className="px-4 text-sm text-muted-foreground">
						{t('instanceAdmin.overview.attentionSignals.empty')}
					</p>
				) : (
					<ul className="flex flex-col divide-y">
						{signals.map((signal) => (
							<AttentionSignalRow key={signal.kind} signal={signal} />
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	)
}
