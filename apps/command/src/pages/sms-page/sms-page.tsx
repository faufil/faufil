import { SMS_LINK_DEFAULT_ORIGIN, type SmsDepositResult, sortSmsPageRecords } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

import { SmsRecordCard } from './sms-record-card'

/** The `/s#…` link the SMS carried, rebuilt from this page's hash. */
export function smsLinkOfHash(hash: string): string | null {
	const payload = hash.replace(/^#/, '')
	return payload === '' ? null : `${SMS_LINK_DEFAULT_ORIGIN}/s#${payload}`
}

// `/sms#…`, a link received by SMS on a phone or a computer without the
// App Terrain. The data stay after `#`: the page asks the server which Operation and Moyen
// they name, shows them, and records nothing before « Confirmer », record by record.
export function SmsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const link = smsLinkOfHash(useLocation({ select: (location) => location.hash }))
	// Keyed by link and record: opening another link (only the hash changes) starts afresh.
	const [results, setResults] = useState<Record<string, SmsDepositResult>>({})
	const resultKey = (index: number) => `${index}:${link}`
	const page = useQuery({
		...trpc.sms.readLink.queryOptions({ link: link ?? '' }),
		enabled: link !== null,
	})
	const confirm = useMutation(
		trpc.sms.confirmRecord.mutationOptions({
			onSuccess: (result) => {
				setResults((previous) => ({ ...previous, [resultKey(result.index)]: result }))
				void queryClient.invalidateQueries({ queryKey: trpc.sms.readLink.queryKey() })
			},
		}),
	)

	const data = page.data
	const error = link === null ? 'empty' : data && !data.ok ? data.reason : null
	const operationId = data?.ok ? data.operation.id : null
	return (
		<main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6">
			<div>
				<h1 className="font-semibold text-xl">{t('smsLink.title')}</h1>
				{data?.ok && <p className="text-sm text-muted-foreground">{data.operation.name}</p>}
			</div>
			{error && <p role="alert">{t(`smsLink.errors.${error}`)}</p>}
			{data?.ok &&
				link &&
				sortSmsPageRecords(data.records).map((record) => (
					<SmsRecordCard
						key={record.index}
						record={record}
						operationId={data.operation.id}
						result={results[resultKey(record.index)]}
						pending={confirm.isPending}
						onConfirm={() =>
							confirm.mutate({
								operationId: data.operation.id,
								link,
								recordIndex: record.index,
							})
						}
					/>
				))}
			<Button size="lg" variant="outline" className="h-12 w-full" asChild>
				{operationId ? (
					<Link to="/operations/$operationId/equipes" params={{ operationId }}>
						{t('common.cancel')}
					</Link>
				) : (
					<Link to="/">{t('common.cancel')}</Link>
				)}
			</Button>
		</main>
	)
}
