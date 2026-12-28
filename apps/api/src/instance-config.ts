// What the Field app needs to know about an instance it was pointed at by hand:
// the App PC origin to send as `Origin` (Better Auth's trustedOrigins check) and the
// basemap style. Public and read-only, no secret in it. `faufil` (`navis` before the rename) is
// the marker that tells an API of ours from any other server answering on that address.

import { serverConfig } from '@faufil/domain'
import { Hono } from 'hono'

export const instanceConfig = new Hono()

instanceConfig.get('/', (c) =>
	c.json({
		service: 'faufil',
		webOrigin: serverConfig().webOrigins[0] ?? null,
		mapStyleUrl: serverConfig().mapStyleUrl ?? null,
	}),
)
