import { type FeedbackKind, feedbackKindSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

const KINDS = feedbackKindSchema.options
type DialogState = { open: boolean; onOpenChange: (open: boolean) => void }

// A per-browser id kept in localStorage, so reports from one PC group together; null
// when storage is unavailable (private mode, blocked cookies).
const WEB_DEVICE_ID_KEY = 'faufil.feedback.deviceId'
function getWebDeviceId(): string | null {
	try {
		let id = localStorage.getItem(WEB_DEVICE_ID_KEY)
		if (!id) {
			id = crypto.randomUUID()
			localStorage.setItem(WEB_DEVICE_ID_KEY, id)
		}
		return id
	} catch {
		return null
	}
}

// The OS version (`userAgentData`'s `platformVersion`, else a UA parse, else null). Web has
// no reliable hardware model: with `platform: 'web'`, this is the operator's only OS signal.
async function readWebOsVersion(): Promise<string | null> {
	const uaData = (
		navigator as Navigator & {
			userAgentData?: {
				getHighEntropyValues?: (hints: string[]) => Promise<{ platformVersion?: string }>
			}
		}
	).userAgentData
	if (uaData?.getHighEntropyValues) {
		try {
			const { platformVersion } = await uaData.getHighEntropyValues(['platformVersion'])
			if (platformVersion) return platformVersion
		} catch {
			// fall through to the UA-string parse
		}
	}
	const match = navigator.userAgent.match(
		/(?:Windows NT|Mac OS X|Android|CPU (?:iPhone )?OS) ([\d._]+)/,
	)
	return match ? match[1].replace(/_/g, '.') : null
}

// The App PC feedback entry: a header button opening the shared form (kind →
// free text → send), full size on the trial page. No diagnostic log, so no attachment.
export function FeedbackButton({ size = 'sm' }: { size?: 'sm' | 'default' }) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<>
			<Button variant="outline" size={size} onClick={() => setOpen(true)}>
				{t('feedback.trigger')}
			</Button>
			<FeedbackDialog open={open} onOpenChange={setOpen} />
		</>
	)
}

// Sends the pathname, build SHA, UA and device context. Also opened from the phone.
export function FeedbackDialog({ open, onOpenChange: setOpen }: DialogState) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const [kind, setKind] = useState<FeedbackKind>('bug')
	const [body, setBody] = useState('')

	const submit = useMutation(
		trpc.feedback.submit.mutationOptions({
			onSuccess: () => {
				setBody('')
				setKind('bug')
				setOpen(false)
			},
		}),
	)

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!body.trim()) return
		void submitFeedback()
	}

	async function submitFeedback() {
		const osVersion = await readWebOsVersion().catch(() => null)
		submit.mutate({
			kind,
			body: body.trim(),
			app: 'command',
			platform: 'web',
			appVersion: import.meta.env.VITE_BUILD_SHA ?? 'dev',
			osVersion,
			deviceModel: null,
			deviceId: getWebDeviceId(),
			userAgent: navigator.userAgent,
			route: window.location.pathname,
			locale: i18n.language,
		})
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('feedback.title')}</DialogTitle>
					<DialogDescription>{t('feedback.description')}</DialogDescription>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
					<label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor="feedback-kind">
						{t('feedback.kindLabel')}
						<Select
							id="feedback-kind"
							value={kind}
							onChange={(event) => setKind(event.target.value as FeedbackKind)}
						>
							{KINDS.map((option) => (
								<option key={option} value={option}>
									{t(`feedback.kinds.${option}`)}
								</option>
							))}
						</Select>
					</label>
					<label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor="feedback-body">
						{t('feedback.bodyLabel')}
						<textarea
							id="feedback-body"
							value={body}
							onChange={(event) => setBody(event.target.value)}
							rows={5}
							maxLength={10_000}
							placeholder={t('feedback.bodyPlaceholder')}
							className="min-h-24 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
						/>
					</label>
					{submit.isError && <p className="text-sm text-destructive">{t('feedback.error')}</p>}
					<Button type="submit" disabled={submit.isPending || !body.trim()}>
						{submit.isPending ? t('feedback.sending') : t('feedback.send')}
					</Button>
				</form>
			</DialogContent>
		</Dialog>
	)
}
