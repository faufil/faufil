import { describe, expect, it } from 'vitest'
import { DemoScenarioError, parseDemoScenario, resolveScenarioPath } from './demo-scenario'

const MINIMAL_VALID_YAML = `
operation:
  name: Test Operation
  type: TRAINING
  center: { lat: 45.8, lon: 4.9 }
poiTypes:
  - { key: comptage, name: Point de comptage, icon: Flag, color: "#2563eb" }
zoneTypes:
  - { key: secteur, name: Secteur, strokeColor: "#16a34a", defaultKind: information }
zones:
  - name: Secteur A
    type: secteur
    ring: [[4.9, 45.8], [4.91, 45.8], [4.91, 45.81], [4.9, 45.81], [4.9, 45.8]]
pois:
  - { name: PC1, type: comptage, lat: 45.8, lon: 4.9 }
teams: [Secteur A]
crews:
  - { name: Binôme A1, team: Secteur A }
  - { name: Véhicule, team: null }
`

describe('parseDemoScenario', () => {
	it('parses a minimal valid scenario, applying defaults', () => {
		const scenario = parseDemoScenario(MINIMAL_VALID_YAML, 'test')
		expect(scenario.operation.name).toBe('Test Operation')
		expect(scenario.operation.crewSpawnRadiusMeters).toBe(2500)
		expect(scenario.zoneTypes[0]?.strokeStyle).toBe('solid')
		expect(scenario.zoneTypes[0]?.strokeWidth).toBe(2)
		expect(scenario.layers).toEqual([])
		expect(scenario.importBatches).toEqual([])
		expect(scenario.crews[1]?.team).toBeNull()
	})

	it('rejects malformed YAML before any structural validation', () => {
		expect(() => parseDemoScenario('operation: [unterminated', 'test')).toThrow(DemoScenarioError)
	})

	it('rejects a POI missing a coordinate, naming the field', () => {
		const yaml = `
operation: { name: Test, type: TRAINING, center: { lat: 45.8, lon: 4.9 } }
poiTypes:
  - { key: comptage, name: Point de comptage, icon: Flag, color: "#2563eb" }
pois:
  - { name: PC1, type: comptage, lon: 4.9 }
`
		try {
			parseDemoScenario(yaml, 'test')
			throw new Error('expected parseDemoScenario to throw')
		} catch (error) {
			expect(error).toBeInstanceOf(DemoScenarioError)
			expect((error as DemoScenarioError).message).toContain('pois.0.lat')
		}
	})

	it('rejects a POI referencing an undeclared POI type, naming the field', () => {
		const yaml = `
operation: { name: Test, type: TRAINING, center: { lat: 45.8, lon: 4.9 } }
pois:
  - { name: PC1, type: nope, lat: 45.8, lon: 4.9 }
`
		try {
			parseDemoScenario(yaml, 'test')
			throw new Error('expected parseDemoScenario to throw')
		} catch (error) {
			expect(error).toBeInstanceOf(DemoScenarioError)
			expect((error as DemoScenarioError).message).toContain('pois.0.type')
			expect((error as DemoScenarioError).message).toContain('undeclared POI type "nope"')
		}
	})

	it('rejects an unclosed Zone ring, naming the field', () => {
		const yaml = `
operation: { name: Test, type: TRAINING, center: { lat: 45.8, lon: 4.9 } }
zoneTypes:
  - { key: secteur, name: Secteur, strokeColor: "#16a34a", defaultKind: information }
zones:
  - name: Secteur A
    type: secteur
    ring: [[4.9, 45.8], [4.91, 45.8], [4.91, 45.81], [4.9, 45.81]]
`
		try {
			parseDemoScenario(yaml, 'test')
			throw new Error('expected parseDemoScenario to throw')
		} catch (error) {
			expect(error).toBeInstanceOf(DemoScenarioError)
			expect((error as DemoScenarioError).message).toContain('zones.0.ring')
			expect((error as DemoScenarioError).message).toContain('not closed')
		}
	})

	it('rejects a layer urlTemplate missing {z}/{x}/{y}, naming the field', () => {
		const yaml = `
operation: { name: Test, type: TRAINING, center: { lat: 45.8, lon: 4.9 } }
layers:
  - name: Hydrographie
    sourceLabel: IGN
    urlTemplate: "https://data.geopf.fr/wmts?LAYER=HYDROGRAPHY"
    attribution: IGN
    defaultOpacity: 70
`
		try {
			parseDemoScenario(yaml, 'test')
			throw new Error('expected parseDemoScenario to throw')
		} catch (error) {
			expect(error).toBeInstanceOf(DemoScenarioError)
			expect((error as DemoScenarioError).message).toContain('layers.0.urlTemplate')
		}
	})

	it('rejects a crew referencing an undeclared team', () => {
		const yaml = `
operation: { name: Test, type: TRAINING, center: { lat: 45.8, lon: 4.9 } }
teams: [Secteur A]
crews:
  - { name: Binôme, team: Secteur Z }
`
		try {
			parseDemoScenario(yaml, 'test')
			throw new Error('expected parseDemoScenario to throw')
		} catch (error) {
			expect(error).toBeInstanceOf(DemoScenarioError)
			expect((error as DemoScenarioError).message).toContain('crews.0.team')
		}
	})

	it('rejects an import batch with a zone but no zoneType', () => {
		const yaml = `
operation: { name: Test, type: TRAINING, center: { lat: 45.8, lon: 4.9 } }
importBatches:
  - name: Lot
    sourceFilename: lot.geojson
    format: geojson
    zones:
      - name: Zone importée
        ring: [[4.9, 45.8], [4.91, 45.8], [4.91, 45.81], [4.9, 45.81], [4.9, 45.8]]
`
		expect(() => parseDemoScenario(yaml, 'test')).toThrow(DemoScenarioError)
	})
})

describe('resolveScenarioPath', () => {
	it('resolves a bare name against docs/scenarios/', () => {
		expect(resolveScenarioPath('wetlands')).toMatch(/docs\/scenarios\/wetlands\.yaml$/)
	})

	it('resolves an explicit relative path against the repo root', () => {
		expect(resolveScenarioPath('docs/scenarios/wetlands.yaml')).toMatch(
			/docs\/scenarios\/wetlands\.yaml$/,
		)
	})

	it('leaves an absolute path untouched', () => {
		expect(resolveScenarioPath('/tmp/custom.yaml')).toBe('/tmp/custom.yaml')
	})
})
