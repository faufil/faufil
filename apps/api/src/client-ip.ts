import { serverConfig } from '@faufil/domain'
import type { Context } from 'hono'
import { pickClientIp } from './pick-client-ip'

// Behind Traefik or Caddy the socket peer is the proxy, see pickClientIp.
export function clientIp(c: Context): string {
	const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined
	const socket = env?.incoming?.socket?.remoteAddress
	return pickClientIp(c.req.header('x-forwarded-for'), socket, serverConfig().trustedProxyHops)
}
