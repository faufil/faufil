import { describe, expect, it } from 'vitest'

import {
	gpxHeader,
	kmlPolygonPlacemark,
	operationExportQuerySchema,
	safeFileName,
	uniqueFileNamer,
	xmlEscape,
} from './operation-export'

describe('operationExportQuerySchema', () => {
	it('reads the data list and the names option', () => {
		expect(operationExportQuerySchema.parse({ data: 'traces,poi,traces', names: '1' })).toEqual({
			data: ['traces', 'poi'],
			names: true,
		})
		expect(operationExportQuerySchema.parse({ data: 'zones' })).toEqual({
			data: ['zones'],
			names: false,
		})
	})

	it('refuses an empty list or an unknown item', () => {
		expect(operationExportQuerySchema.safeParse({ data: '' }).success).toBe(false)
		expect(operationExportQuerySchema.safeParse({ data: ',' }).success).toBe(false)
		expect(operationExportQuerySchema.safeParse({ data: 'traces,messages' }).success).toBe(false)
		expect(operationExportQuerySchema.safeParse({ data: 'poi', names: 'yes' }).success).toBe(false)
	})
})

describe('XML', () => {
	it('escapes markup and drops characters XML refuses', () => {
		expect(xmlEscape(`<a href="x">Tom & Jerry's</a>\u0001\t`)).toBe(
			'&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;\t',
		)
		expect(gpxHeader('VSAV <1>')).toContain('<name>VSAV &lt;1&gt;</name>')
	})

	it('writes the holes of a polygon as inner boundaries', () => {
		const square = [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 0],
		]
		const kml = kmlPolygonPlacemark('Z', { statut: 'active' }, [square, square])
		expect(kml.match(/<innerBoundaryIs>/g)).toHaveLength(1)
		expect(kml).toContain('<coordinates>0,0 1,0 1,1 0,0</coordinates>')
	})
})

describe('file names', () => {
	it('drops accents and forbidden characters', () => {
		expect(safeFileName('Équipe n°1 / Lyon: "VSAV"')).toBe('Equipe-n-1-Lyon-VSAV')
		expect(safeFileName('???')).toBe('sans-nom')
	})

	it('tells apart two Moyens of the same name', () => {
		expect(['VSAV', 'vsav', 'VSAV-2', 'Autre'].map(uniqueFileNamer())).toEqual([
			'VSAV',
			'vsav-2',
			'VSAV-2-2',
			'Autre',
		])
	})
})
