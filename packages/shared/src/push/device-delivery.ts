// The dispatcher's last step: one payload to every registered device of a set
// of Users, through the transport of each device's channel. Best-effort: a dead address is
// pruned, a transient error is the transport's to report.
import type { DeviceChannel } from '@faufil/domain'

import type { NotificationPayload, NotificationTransport } from './transport'

export type DispatchDevice = {
	channel: DeviceChannel
	address: string
	criticalGranted?: boolean
	// The App Terrain build, as registered (`1.63.0 (1934)`). Null when unknown.
	appVersion?: string | null
}

export interface DeviceDeliveryDeps {
	transports: NotificationTransport[]
	listDevices: (userIds: string[]) => Promise<Array<DispatchDevice>>
	pruneAddress: (address: string) => Promise<unknown>
}

// `payload` is built only once a device exists, so a lookup it needs is skipped otherwise.
export type DeliverToUsers = (
	userIds: string[],
	payload: () => Promise<NotificationPayload>,
) => Promise<void>

export function createDeviceDelivery(deps: DeviceDeliveryDeps): DeliverToUsers {
	const transportByChannel = new Map(
		deps.transports.map((transport) => [transport.channel, transport]),
	)
	async function deliverToDevice(device: DispatchDevice, payload: NotificationPayload) {
		const transport = transportByChannel.get(device.channel)
		// A channel with no transport on this deployment — e.g. iOS/APNs on a
		// self-hosted box (iOS push is managed-tier only). Skip cleanly.
		if (!transport) return
		// A device that hasn't declared the piercing grant gets the ordinary notification:
		// `critical` on a device that can't render it would be dropped or
		// silently downgraded by the OS, so we decide here, where it's testable.
		const devicePayload: NotificationPayload =
			payload.renderMode === 'critical' && !device.criticalGranted
				? { ...payload, renderMode: 'alert' }
				: payload
		const result = await transport.deliver(device.address, devicePayload, {
			appVersion: device.appVersion ?? null,
		})
		if (result === 'dead') await deps.pruneAddress(device.address)
	}
	return async (userIds, payload) => {
		const devices = await deps.listDevices(userIds)
		if (devices.length === 0) return
		const built = await payload()
		for (const device of devices) await deliverToDevice(device, built)
	}
}
