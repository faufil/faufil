// A failed Alerte e-mail is tried again after 30 s, 2 min and 10 min, per recipient, as
// long as the Alerte is still open (not taken in charge, not closed) and the server did not
// refuse the address for good (SMTP 5xx). The pending tries live in memory: a server restart
// loses them, and the escalation at 10 minutes sends a new e-mail anyway.
import { alerts, db, eq } from '@faufil/db'

import { reportBackgroundFailure, runInBackground } from './background-task'

/** Waits between two tries of the same e-mail. */
export const ALERT_EMAIL_RETRY_DELAYS_MS = [30_000, 120_000, 600_000] as const

export interface AlertEmailOptions {
	/** Resolves after `ms`. Tests pass one that resolves at once. */
	wait?: (ms: number) => Promise<void>
}

function waitUnref(ms: number): Promise<void> {
	return new Promise((resolve) => {
		// A pending try must not keep the process alive on shutdown.
		setTimeout(resolve, ms).unref?.()
	})
}

/** SMTP 5xx (RFC 5321 §4.2.1): the server refuses for good, trying again changes nothing. */
export function isPermanentEmailFailure(error: unknown): boolean {
	if (typeof error !== 'object' || error === null) return false
	const code = (error as { responseCode?: unknown }).responseCode
	return typeof code === 'number' && code >= 500 && code < 600
}

async function isAlertStillOpen(alertId: string): Promise<boolean> {
	const [row] = await db.select({ state: alerts.state }).from(alerts).where(eq(alerts.id, alertId))
	return row?.state === 'open'
}

async function sendWithRetries(
	attempt: () => Promise<void>,
	stillWanted: () => Promise<boolean>,
	onFailure: (error: unknown) => void,
	wait: (ms: number) => Promise<void>,
): Promise<void> {
	for (let tries = 0; ; tries++) {
		try {
			await attempt()
			return
		} catch (error) {
			onFailure(error)
			if (isPermanentEmailFailure(error)) return
		}
		const delay = ALERT_EMAIL_RETRY_DELAYS_MS[tries]
		if (delay === undefined) return
		await wait(delay)
		if (!(await stillWanted())) return
	}
}

/**
 * Sends to each address once, each on its own: a failing address never delays the others.
 */
export async function sendEachWithRetries(
	addresses: string[],
	send: (to: string) => Promise<void>,
	context: { alertId: string; ids: { operationId: string } } & AlertEmailOptions,
): Promise<void> {
	const { alertId, ids, wait = waitUnref } = context
	await Promise.all(
		[...new Set(addresses)].map((to) =>
			runInBackground('alert.email-send', ids, () =>
				sendWithRetries(
					() => send(to),
					() => isAlertStillOpen(alertId),
					(error) => reportBackgroundFailure('alert.email-send', ids, error),
					wait,
				),
			),
		),
	)
}
