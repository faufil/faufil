// The `notifyOperator` seam. New feedback fires a narrow "tell the
// operator" call; the transport is a pluggable detail, as it is
// for push. Resolved once from env, same idiom as `routing.ts`'s
// `routingProvider` and `packages/db/src/email.ts`'s transporter: no call site ever
// switches on the env.
//
//   FEEDBACK_WEBHOOK_URL set → chat webhook (Discord/Slack), the managed-beta override
//   else FEEDBACK_NOTIFY_EMAIL set → email over the self-hosted SMTP, the default
//   else → no-op (a self-hosted box with neither configured simply doesn't ping)
//
// The ping is best-effort: the caller (`feedback.submit`) fires it after the row is
// persisted and swallows any failure, so a down SMTP/webhook never fails the write —
// the submission already durably lives in the `feedback` table (the system of record).
import { sendEmail } from '@faufil/db'
import { type Feedback, escapeHtml, serverConfig } from '@faufil/domain'

export interface OperatorNotifier {
	notify(feedback: Feedback): Promise<void>
}

// A plain-text rendering carrying the full body + every Tier-1/Tier-2 field, so the
// operator can action a report straight from the ping without opening any screen.
export function formatFeedbackText(feedback: Feedback): string {
	const lines = [
		`[${feedback.kind.toUpperCase()}] feedback from ${feedback.submitterLabel}`,
		'',
		feedback.body,
		'',
		'— context —',
		`app: ${feedback.app} (${feedback.platform})`,
		`version: ${feedback.appVersion}`,
		// The five structured device fields, each on its own line so the operator can
		// triage straight from the ping — no merged `os/device` string.
		`tracker: ${feedback.trackerKind ?? '—'}`,
		`os: ${feedback.platform}`,
		`os version: ${feedback.osVersion ?? '—'}`,
		`device model: ${feedback.deviceModel ?? '—'}`,
		`device id: ${feedback.deviceId ?? '—'}`,
		`user agent: ${feedback.userAgent ?? '—'}`,
		`route: ${feedback.route ?? '—'}`,
		`locale: ${feedback.locale}`,
		`operation: ${feedback.operationLabel ?? '—'}`,
		`organization: ${feedback.organizationLabel ?? '—'}`,
		`submitted: ${feedback.createdAt.toISOString()}`,
		`feedback id: ${feedback.id}`,
	]
	if (feedback.diagnosticLog) {
		lines.push('', '— diagnostic log —', feedback.diagnosticLog)
	}
	return lines.join('\n')
}

// The email body — the same text, HTML-escaped inside a <pre> so a diagnostic log's
// angle brackets can't inject markup.
export function formatFeedbackHtml(feedback: Feedback): string {
	return `<pre style="white-space:pre-wrap;font-family:monospace">${escapeHtml(formatFeedbackText(feedback))}</pre>`
}

function feedbackSubject(feedback: Feedback): string {
	const preview = feedback.body.replace(/\s+/g, ' ').trim().slice(0, 80)
	return `[Faufil feedback] ${feedback.kind}: ${preview}`
}

// Email over the existing self-hosted SMTP, the shipped default. `send`
// is injectable so the transport can be exercised without a live SMTP (mirrors the
// injectable `fetch` of the ORS/Photon providers).
export class EmailOperatorNotifier implements OperatorNotifier {
	constructor(
		private readonly to: string,
		private readonly send: typeof sendEmail = sendEmail,
	) {}

	async notify(feedback: Feedback): Promise<void> {
		await this.send({
			to: this.to,
			subject: feedbackSubject(feedback),
			html: formatFeedbackHtml(feedback),
		})
	}
}

// Chat webhook (Discord/Slack), the optional managed-beta override. Posts both
// `content` (Discord) and `text` (Slack) so one URL works for either; each service
// ignores the key it doesn't use.
export class WebhookOperatorNotifier implements OperatorNotifier {
	constructor(
		private readonly url: string,
		private readonly fetchImpl: typeof fetch = fetch,
	) {}

	async notify(feedback: Feedback): Promise<void> {
		const message = formatFeedbackText(feedback)
		const response = await this.fetchImpl(this.url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ content: message, text: message }),
		})
		if (!response.ok) {
			throw new Error(`feedback webhook failed: ${response.status}`)
		}
	}
}

// No transport configured — a self-hosted deployment that set neither env var simply
// doesn't ping (the row is still persisted). Never throws.
export const noopOperatorNotifier: OperatorNotifier = {
	async notify(): Promise<void> {},
}

// Resolve the notifier from an env bag — a pure function so the precedence is
// unit-testable without touching the module singleton. Webhook wins over email when
// both are set (webhook is the override).
export function resolveOperatorNotifier(env: NodeJS.ProcessEnv): OperatorNotifier {
	const { webhookUrl, notifyEmail } = serverConfig(env).feedback
	if (webhookUrl) return new WebhookOperatorNotifier(webhookUrl)
	if (notifyEmail) return new EmailOperatorNotifier(notifyEmail)
	return noopOperatorNotifier
}

// Resolved once at module load, same idiom as `routingProvider`.
export const operatorNotifier: OperatorNotifier = resolveOperatorNotifier(process.env)
