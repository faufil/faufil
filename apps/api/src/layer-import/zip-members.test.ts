import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { storedZip } from './test-zip'
import { geoPackageMemberOf, zipMemberNames } from './zip-members'

describe('zipMemberNames', () => {
	let dir: string

	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'navis-zip-'))
	})

	afterEach(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	it('lists the members of a zip, past a trailing comment', async () => {
		const path = join(dir, 'a.zip')
		await writeFile(
			path,
			storedZip(
				[
					{ name: 'README.txt', data: Buffer.from('hello') },
					{ name: 'hotosm_roads.gpkg', data: Buffer.from('gpkg') },
				],
				'exported',
			),
		)
		expect(await zipMemberNames(path)).toEqual(['README.txt', 'hotosm_roads.gpkg'])
	})

	it('finds nothing in a file that is not a zip', async () => {
		const path = join(dir, 'b.zip')
		await writeFile(path, 'not a zip at all')
		expect(await zipMemberNames(path)).toEqual([])
	})
})

describe('geoPackageMemberOf', () => {
	it('picks the GeoPackage of a zip', () => {
		expect(geoPackageMemberOf(['a.txt', 'data/roads.gpkg'])).toBe('data/roads.gpkg')
	})

	it('refuses a name that climbs out of the zip or reads as a GDAL path', () => {
		expect(geoPackageMemberOf(['../x.gpkg', '/vsicurl/x.gpkg', 'a/../../b.gpkg'])).toBeNull()
	})

	it('finds none in a shapefile zip', () => {
		expect(geoPackageMemberOf(['a.shp', 'a.dbf', 'a.shx', 'a.prj'])).toBeNull()
	})
})
