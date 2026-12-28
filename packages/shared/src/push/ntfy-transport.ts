// Android push via self-hosted ntfy + UnifiedPush. The device's UnifiedPush
// distributor (ntfy-android) hands the app server an endpoint URL, stored as the device
// `address`; delivery is a plain POST of the categorical payload to that URL. This works
// over the off-grid LAN (the self-hosted box runs its own ntfy) with zero Google dependency
// — the degoogled path. A dead endpoint (404/410) is reported so the dispatcher prunes the
// stale registry row. A private or local target is refused unless listed.
import type { DeviceChannel } from '@faufil/domain'

import { type PushPostOptions, normalizeAllowedHosts, postToPushAddress } from './push-address'
import type { DeliveryResult, NotificationPayload, NotificationTransport } from './transport'

const UNIFIEDPUSH_CHANNEL: DeviceChannel = 'unifiedpush'

type NtfyOptions = Omit<PushPostOptions, 'allowedHosts'> & { allowedHosts?: string[] }

export function createNtfyTransport(options: NtfyOptions = {}): NotificationTransport {
	const postOptions = {
		...options,
		allowedHosts: normalizeAllowedHosts(options.allowedHosts ?? []),
	}
	return {
		channel: UNIFIEDPUSH_CHANNEL,
		async deliver(address: string, payload: NotificationPayload): Promise<DeliveryResult> {
			// Ntfy's maximum priority (5), which its UnifiedPush bridge
			// maps to a high-priority message that traverses Doze; ordinary ones stay default.
			const headers: Record<string, string> = { 'Content-Type': 'application/json' }
			if (payload.renderMode === 'critical') headers.Priority = '5'
			try {
				const body = JSON.stringify(payload)
				const status = await postToPushAddress(address, { headers, body }, postOptions)
				// A gone endpoint (distributor uninstalled, subscription expired): pruned.
				if (status === 404 || status === 410) return 'dead'
				return status >= 200 && status < 300 ? 'delivered' : 'error'
			} catch {
				// Network error, unreachable, or a refused address (the row stays):
				// best-effort, so drop it (the event is still picked up at the next heartbeat).
				return 'error'
			}
		},
	}
}
