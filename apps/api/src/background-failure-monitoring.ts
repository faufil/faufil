// Sends a failure of background work (`packages/shared/src/background-task.ts`:
// solo outing sweep, position pipeline, Alerte e-mail...) to GlitchTip. `initMonitoring`
// returns it once Sentry is set up, and index.ts plugs it in; without a DSN there is no
// reporter and only the log line is written.
//
// The `label` (a fixed string) goes as a tag, to group and filter failures; the `ids`
// (internal identifiers only) as context. `beforeSend` (monitoring.ts) still scrubs the
// event. The failure's shape is written out rather than imported: loading `@faufil/shared`
// opens the MQTT connection, and monitoring.ts is loaded before anything else.
import * as Sentry from '@sentry/hono/node'

export function captureBackgroundFailure(failure: {
	label: string
	ids: Readonly<Record<string, string | null | undefined>>
	error: unknown
}): void {
	Sentry.captureException(failure.error, {
		tags: { background_task: failure.label },
		contexts: { background_task: { label: failure.label, ...failure.ids } },
	})
}
