import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { convertLayerToGeoJson } from './gdal'

describe('convertLayerToGeoJson', () => {
	let dir: string

	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'navis-gdal-'))
	})

	afterEach(async () => {
		vi.unstubAllEnvs()
		await rm(dir, { recursive: true, force: true })
	})

	// GDAL 3.13 does this on a GeoPackage it cannot read: an error on stderr, exit code 0
	// and an empty file. It used to reach the user as « Source trop volumineuse ».
	it('refuses as unreadable a conversion that succeeds with an empty file', async () => {
		const fake = join(dir, 'ogr2ogr')
		await writeFile(fake, '#!/bin/sh\n: > "$3"\n')
		await chmod(fake, 0o755)
		vi.stubEnv('PATH', dir)
		await expect(
			convertLayerToGeoJson('geopackage', join(dir, 'a.gpkg'), 'a', join(dir, 'out.geojson')),
		).rejects.toMatchObject({ code: 'unreadable' })
	})
})
