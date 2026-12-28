// The e-mail that accompanies the push for a raised or escalated Alerte.
// Categorical like the push: the cause, the Operation's name and a link to
// it, never a position nor a person's name. Faufil stores no language preference per User,
// so the message carries both languages, French first. Sent over the self-hosted SMTP;
// a failure is logged and never prevents the push nor the Alerte.
import { db, eq, inArray, operations, sendEmail, users } from '@faufil/db'
import { type AlertCause, alertCauseSchema, escapeHtml, serverConfig } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import { type AlertEmailOptions, sendEachWithRetries } from './alert-email-retry'
import { alertOfEntry } from './alert-of-entry'
import { runInBackground } from './background-task'
import type { DispatchLogEntry } from './push/resolve-recipients'

const EMAIL_CODES = ['ALERT_RAISED', 'ALERT_ESCALATED'] as const

export function isAlertEmailCode(code: string): boolean {
	return (EMAIL_CODES as readonly string[]).includes(code)
}

export function buildAlertEmail(input: {
	escalated: boolean
	cause: AlertCause
	operationName: string
	operationUrl: string
}): { subject: string; html: string } {
	const subjects: string[] = []
	const blocks: string[] = []
	for (const language of ['fr', 'en']) {
		const i18n = createI18nInstance(language)
		const t = i18n.t.bind(i18n)
		const params = { cause: t(`alertEmail.cause.${input.cause}`), operation: input.operationName }
		subjects.push(
			t(input.escalated ? 'alertEmail.escalatedSubject' : 'alertEmail.raisedSubject', params),
		)
		blocks.push(
			[
				`<p>${escapeHtml(t(input.escalated ? 'alertEmail.escalatedBody' : 'alertEmail.raisedBody', params))}</p>`,
				`<p>${escapeHtml(t('alertEmail.openLink', { url: input.operationUrl }))}</p>`,
				`<p>${escapeHtml(t('alertEmail.detailsInApp'))}</p>`,
			].join(''),
		)
	}
	return { subject: subjects.join(' / '), html: blocks.join('<hr>') }
}

export async function sendAlertEmails(
	entry: DispatchLogEntry,
	recipientIds: string[],
	send: typeof sendEmail = sendEmail,
	options: AlertEmailOptions = {},
): Promise<void> {
	if (!isAlertEmailCode(entry.code) || recipientIds.length === 0) return
	const ids = { operationId: entry.operationId }
	await runInBackground('alert.email-prepare', ids, async () => {
		const alert = await alertOfEntry(entry)
		if (!alert) return
		const cause = alertCauseSchema.parse(alert.cause)
		const [operation] = await db
			.select({ name: operations.name })
			.from(operations)
			.where(eq(operations.id, entry.operationId))
		if (!operation) return
		const origin = serverConfig().webOrigins[0] ?? ''
		const { subject, html } = buildAlertEmail({
			escalated: entry.code === 'ALERT_ESCALATED',
			cause,
			operationName: operation.name,
			operationUrl: `${origin.replace(/\/$/, '')}/operations/${entry.operationId}`,
		})
		const addresses = await db
			.select({ email: users.email })
			.from(users)
			.where(inArray(users.id, recipientIds))
		await sendEachWithRetries(
			addresses.map((address) => address.email),
			(to) => send({ to, subject, html }),
			{ alertId: alert.id, ids, ...options },
		)
	})
}
