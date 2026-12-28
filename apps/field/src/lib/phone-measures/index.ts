// The Mesures du téléphone, on Android and on the iPhone. The native
// module writes the rows; this file decides when it runs and sends what it kept.
// It runs only when the server asks for it and position tracking is active: a Pause
// « Indisponible », the end of the Affectation and the sign-out stop it; the sign-out and the
// local wipe also drop the rows (stop-tracking.ts). An error here never stops the tracking.
import { getAppVersionValue } from '../app-version'
import { loadMissionContext } from '../mission-context'
import type { createFieldTrpcClient } from '../trpc'
import { forgetMeasureFlag, loadMeasureFlag, refreshMeasureFlag } from './config'
import { nativePhoneMeasures } from './native'
import { forgetPhoneMeasuresStatus } from './status'
import { type SendPhoneMeasures, flushPhoneMeasures } from './upload'

export interface PhoneMeasuresClient {
	fetchConfig: () => Promise<{ measure: boolean }>
	send: SendPhoneMeasures
}

export function phoneMeasuresClient(
	trpcClient: Pick<ReturnType<typeof createFieldTrpcClient>, 'phoneMeasure'>,
): PhoneMeasuresClient {
	return {
		fetchConfig: () => trpcClient.phoneMeasure.config.query(),
		send: (input) => trpcClient.phoneMeasure.ingest.mutate(input),
	}
}

// Bumped by every stop, Pause « Indisponible » included: a start still waiting on the server
// when tracking ends or pauses (a sign-out or a Pause during the config request) must not
// start the measure after it.
let generation = 0

function appVersion(): string | undefined {
	const version = getAppVersionValue()
	return version === '—' ? undefined : version
}

/**
 * Tracking is active for this Operation: ask the server, then start (or keep) the measure and
 * send what is waiting. When the server says no, stop and drop the rows: none is written.
 */
export async function runPhoneMeasures(
	client: PhoneMeasuresClient,
	operationId: string,
	soloOutingActive: boolean,
): Promise<void> {
	if (!nativePhoneMeasures.isAvailable()) return
	const started = generation
	const measure = await refreshMeasureFlag(client.fetchConfig)
	if (started !== generation) return
	if (!measure) {
		await nativePhoneMeasures.clear()
		return
	}
	await nativePhoneMeasures.start({ operationId, soloOutingActive, appVersion: appVersion() })
	await sendPhoneMeasures(client)
}

/**
 * The headless task, app killed: starts again with the last answer kept, without asking, and
 * sends. It does not know about a Sortie en solo; the native side keeps what it had. A Pause
 * « Indisponible » set while the app was closed reaches it through the stored mission
 * context (the same source transistorsoft-provider.ts seeds the SDK's pause from).
 */
export async function runPhoneMeasuresInBackground(
	client: PhoneMeasuresClient,
	operationId: string,
): Promise<void> {
	if (!nativePhoneMeasures.isAvailable() || !(await loadMeasureFlag())) return
	const context = await loadMissionContext().catch(() => null)
	if (context?.assetStatus?.code === 'unavailable') {
		await nativePhoneMeasures.stop()
		return
	}
	await nativePhoneMeasures.start({ operationId, appVersion: appVersion() })
	await sendPhoneMeasures(client)
}

/** At most once a minute (upload.ts). */
export async function sendPhoneMeasures(client: PhoneMeasuresClient): Promise<void> {
	try {
		await flushPhoneMeasures({ native: nativePhoneMeasures, send: client.send })
	} catch (error) {
		console.warn('[phone-measures] flush failed', error)
	}
}

/** Pause « Indisponible » (usePhoneMeasures.ts). */
export function stopPhoneMeasures(): Promise<void> {
	generation++
	return nativePhoneMeasures.stop()
}

/** Tracking ended (stop-tracking.ts). `dropRows`: sign-out and local wipe, which also forget the server's answer. */
export async function endPhoneMeasures(dropRows: boolean): Promise<void> {
	generation++
	if (!dropRows) return nativePhoneMeasures.stop()
	await forgetMeasureFlag()
	await forgetPhoneMeasuresStatus()
	await nativePhoneMeasures.clear()
}
export const setPhoneMeasuresSoloOuting = (active: boolean) =>
	nativePhoneMeasures.setSoloOuting(active)
