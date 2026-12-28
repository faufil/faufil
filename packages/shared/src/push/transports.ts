// Transport assembly, kept out of any single transport's own
// file so adding one (FCM, say) costs exactly one line here, never touching the
// dispatcher, the device registry or the other transports. Also the single source the
// server's channel announcement (`device.pushChannels`) reads, so the app never registers
// an address on a channel this deployment can't actually deliver on.
import { type DeviceChannel, serverConfig } from '@faufil/domain'

import { apnsConfigFromEnv, createApnsTransport } from './apns-transport'
import { createFcmTransport, fcmConfigFromEnv } from './fcm-transport'
import { createNtfyTransport } from './ntfy-transport'
import type { NotificationTransport } from './transport'

// The transports the production dispatcher runs with: always ntfy/UnifiedPush (Android),
// plus APNs and FCM each only when its managed-tier config is present in the
// environment: the "no APNs or Google secret on self-hosted" guarantee.
export function pushTransportsFromEnv(
	env: NodeJS.ProcessEnv = process.env,
): NotificationTransport[] {
	const allowedHosts = serverConfig(env).unifiedPushAllowedHosts
	const transports: NotificationTransport[] = [createNtfyTransport({ allowedHosts })]
	const apns = apnsConfigFromEnv(env)
	if (apns) transports.push(createApnsTransport(apns))
	const fcm = fcmConfigFromEnv(env)
	if (fcm) transports.push(createFcmTransport(fcm))
	return transports
}

// The channels `device.pushChannels` announces to a connected client: only a channel with
// an actual transport on this deployment is ever worth registering an address for.
export function activePushChannels(env: NodeJS.ProcessEnv = process.env): DeviceChannel[] {
	return pushTransportsFromEnv(env).map((transport) => transport.channel)
}
