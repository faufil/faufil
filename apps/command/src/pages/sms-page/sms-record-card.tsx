import { type SmsDepositResult, formatDistanceMeters } from '@faufil/domain'
import { formatAgeSince } from '@faufil/i18n'
import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, MapPin, MessageSquare, Siren, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { formatClockTime } from '@/lib/operation-planned-end'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { CoordinatePreviewMap } from '../operation-workspace/place-by-coordinates/coordinate-preview-map'

const SOS_BUTTON = 'bg-red-700 text-white hover:bg-red-800'
export type SmsPageRecord = Extract<
	RouterOutputs['sms']['readLink'],
	{ ok: true }
>['records'][number]

const ICON = { sos: Siren, position: MapPin, message: MessageSquare }

interface CardProps {
	record: SmsPageRecord
	operationId: string
	result: SmsDepositResult | undefined
	onConfirm: () => void
	pending: boolean
}

// (screens 07, 08 and 09 of docs/design-refs/2322-sms): one record of the link, and
// « Confirmer » for it. The time, position and message come from the link; the Moyen's name
// from the server.
export function SmsRecordCard(props: CardProps) {
	const { t } = useTranslation()
	const { record, result } = props
	const sosDone = record.kind === 'sos' && result?.status === 'accepted'
	const Icon = ICON[record.kind]
	const assetName = record.asset?.name ?? t('smsLink.unknownAsset')
	return (
		<article className="overflow-hidden rounded-xl border bg-background" data-kind={record.kind}>
			<header
				className={cn(
					'flex items-center gap-3 px-4 py-3',
					record.kind === 'sos' ? 'bg-red-700 text-white' : 'border-b bg-card',
				)}
			>
				<Icon className="size-6 shrink-0" aria-hidden />
				<div className="min-w-0">
					<h2 className="font-semibold text-lg">
						{t(sosDone ? 'smsLink.done.sos' : `smsLink.heading.${record.kind}`)}
					</h2>
					<p className="truncate text-sm">
						{sosDone ? t('smsLink.done.sosSubtitle', { asset: assetName }) : assetName}
					</p>
				</div>
			</header>
			{record.position && <CoordinatePreviewMap point={record.position} current={null} dot />}
			<div className="flex flex-col gap-3 p-4">
				{result ? <SmsRecordResult {...props} result={result} /> : <SmsRecordBody {...props} />}
			</div>
		</article>
	)
}

function SmsRecordBody(props: CardProps) {
	const { record, operationId } = props
	const { t, i18n } = useTranslation()
	const lang = i18n.language
	const time = (iso: string) => formatClockTime(new Date(iso), lang)
	const handled = record.received !== null || record.alertId !== null
	return (
		<>
			{record.newerOnMap && !handled && (
				<Alert variant="warning" className="flex items-start gap-2">
					<TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
					{t('smsLink.newerOnMap', { time: time(record.newerOnMap) })}
				</Alert>
			)}
			<div>
				<p className="font-semibold">
					{t(record.position ? 'smsLink.capturedAt' : 'smsLink.writtenAt', {
						time: time(record.at),
						age: formatAgeSince(t, new Date(record.at), new Date()),
					})}
				</p>
				{record.position && (
					<p className="text-sm text-muted-foreground tabular-nums">
						{positionText(record.position, lang, t)}
					</p>
				)}
			</div>
			{record.message && (
				<p className="whitespace-pre-wrap rounded-xl bg-muted px-3 py-2 text-sm">
					{record.message}
				</p>
			)}
			<SmsRecordAction {...props} />
			{record.alertId && record.asset && (
				<AssetLink operationId={operationId} assetId={record.asset.id} label="openAlert" />
			)}
		</>
	)
}

// What is already known of the record, why it cannot be confirmed, or « Confirmer ».
function SmsRecordAction({ record, onConfirm, pending }: CardProps) {
	const { t, i18n } = useTranslation()
	const time = (iso: string) => formatClockTime(new Date(iso), i18n.language)
	const confirmKey = record.kind === 'position' && record.newerOnMap ? 'older' : record.kind
	return record.received ? (
		<p className="text-sm">
			{record.received.viaName
				? t('smsLink.received', {
						time: time(record.received.at),
						name: record.received.viaName,
					})
				: t('smsLink.receivedNoName', { time: time(record.received.at) })}
		</p>
	) : record.alertId ? (
		<p className="text-sm">{t('smsLink.knownSos')}</p>
	) : record.blockedBy ? (
		<p className="text-sm text-muted-foreground">{t(`smsLink.blocked.${record.blockedBy}`)}</p>
	) : (
		<Button
			size="lg"
			className={cn('h-12 w-full', record.kind === 'sos' && SOS_BUTTON)}
			disabled={pending}
			onClick={onConfirm}
		>
			{t(`smsLink.confirm.${confirmKey}`)}
		</Button>
	)
}

function SmsRecordResult({
	record,
	result,
	operationId,
}: CardProps & { result: SmsDepositResult }) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const acknowledge = useMutation(trpc.alert.acknowledge.mutationOptions())
	if (result.status === 'refused') {
		return (
			<p className="text-sm text-destructive">
				{t(`smsLink.refusal.${result.reason ?? 'corrupt'}`)}
			</p>
		)
	}
	const time = formatClockTime(new Date(record.at), i18n.language)
	const facts = [
		record.position &&
			(result.status === 'older' ? t('smsLink.done.kept') : t('smsLink.done.placed', { time })),
		record.kind === 'sos' && result.status === 'accepted' && t('smsLink.done.notified'),
		record.kind === 'message' && t('smsLink.done.message'),
	].filter((fact): fact is string => Boolean(fact))
	const alertId = result.alertId
	return (
		<>
			{result.status === 'known' && <p className="text-sm">{t('smsLink.knownSos')}</p>}
			<ul className="flex flex-col gap-2">
				{facts.map((fact) => (
					<li key={fact} className="flex items-center gap-3">
						<Check className="size-5 shrink-0 text-primary" aria-hidden />
						{fact}
					</li>
				))}
			</ul>
			{record.kind === 'sos' &&
				alertId &&
				result.status === 'accepted' &&
				!acknowledge.isSuccess && (
					<Button
						size="lg"
						className={cn('h-12 w-full', SOS_BUTTON)}
						disabled={acknowledge.isPending}
						onClick={() => acknowledge.mutate({ id: alertId })}
					>
						{t('workspace.alerts.acknowledge')}
					</Button>
				)}
			{record.asset && (
				<AssetLink operationId={operationId} assetId={record.asset.id} label="openMap" />
			)}
		</>
	)
}

function AssetLink({
	operationId,
	assetId,
	label,
}: {
	operationId: string
	assetId: string
	label: 'openAlert' | 'openMap'
}) {
	const { t } = useTranslation()
	return (
		<Button size="lg" variant="outline" className="h-12 w-full" asChild>
			<Link
				to="/operations/$operationId/equipes"
				params={{ operationId }}
				search={{ asset: assetId }}
			>
				{t(`smsLink.${label}`)}
			</Link>
		</Button>
	)
}

function positionText(
	position: NonNullable<SmsPageRecord['position']>,
	lang: string,
	t: ReturnType<typeof useTranslation>['t'],
) {
	const text = `${position.lat.toFixed(5)}, ${position.lon.toFixed(5)}`
	if (position.accuracyMeters === null) return text
	return t('smsLink.accuracy', {
		position: text,
		distance: formatDistanceMeters(position.accuracyMeters, lang),
	})
}
