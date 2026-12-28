import { describe, expect, it } from 'vitest'
import { EXTRA_ICON_NODES, ICON_NAMES, type IconName } from './icon'

// The first 179 names, in order: stored Types carry these keys.
const NAMES_BEFORE_2363 = 179

const LUCIDE_2363: IconName[] = [
	'UtilityPole',
	'GlassWater',
	'FingerprintPattern',
	'HouseCrack',
	'BoneFracture',
	'Ear',
	'Sprout',
	'Rabbit',
	'Squirrel',
	'Turtle',
	'Feather',
	'PersonRunning',
	'PersonCycling',
	'Timer',
	'Music',
	'Ticket',
	'Dam',
	'Church',
	'Castle',
	'Baby',
	'Soup',
	'Shirt',
	'ShoppingBasket',
	'SolarPanel',
	'RadioTower',
	'Cctv',
	'WifiOff',
	'Faucet',
	'Drill',
	'Barrel',
]

const DRAWN_BY_1771: string[] = [
	'Bulldozer',
	'Crane',
	'FireHydrant',
	'Firetruck',
	'FlagSquare',
	'FlagSwallowtail',
	'HeavyTruck',
	'Helipad',
	'InflatableBoat',
	'JetSki',
	'OffRoadCar',
	'Parachute',
	'Quad',
	'Speedboat',
] satisfies IconName[]

describe('ICON_NAMES', () => {
	it('holds 239 names without a duplicate', () => {
		expect(ICON_NAMES).toHaveLength(239)
		expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length)
	})

	it('appends the 60 new names after the 179 existing keys', () => {
		expect(ICON_NAMES[0]).toBe('Truck')
		expect(ICON_NAMES[NAMES_BEFORE_2363 - 1]).toBe('CircleQuestionMark')
		const added = ICON_NAMES.slice(NAMES_BEFORE_2363)
		const drawn = Object.keys(EXTRA_ICON_NODES).filter((name) => !DRAWN_BY_1771.includes(name))
		expect([...added].sort()).toEqual([...LUCIDE_2363, ...drawn].sort())
	})
})

describe('EXTRA_ICON_NODES', () => {
	it('draws the 44 icons Lucide does not ship', () => {
		expect(Object.keys(EXTRA_ICON_NODES).sort()).toEqual(
			[
				...DRAWN_BY_1771,
				// Tabler
				'UTurn',
				'Stretcher',
				'Sos',
				'Ladder',
				'HandStop',
				'ScubaDiving',
				'Snowboarding',
				'Windsock',
				'Campfire',
				'Mushroom',
				'Deer',
				'Horse',
				'Pig',
				'Bat',
				'Butterfly',
				'Flood',
				'WindTurbine',
				'Pipeline',
				// Drawn for this project
				'Smoke',
				'LogPile',
				'Nest',
				'Defibrillator',
				'Buoy',
				'Cave',
				'Snowmobile',
				'Chainsaw',
				'WaterTank',
				'RoadGate',
				'FinishFlag',
				'Excavator',
			].sort(),
		)
	})

	it('only uses tags both apps and the sprite script can draw', () => {
		for (const node of Object.values(EXTRA_ICON_NODES)) {
			expect(node.length).toBeGreaterThan(0)
			for (const [tag, attributes] of node) {
				expect(['path', 'circle']).toContain(tag)
				expect(Object.keys(attributes).length).toBeGreaterThan(0)
			}
		}
	})

	it('leaves out the invisible 24x24 frame Tabler files start with', () => {
		for (const node of Object.values(EXTRA_ICON_NODES)) {
			for (const [, attributes] of node) expect(attributes.d).not.toBe('M0 0h24v24H0z')
		}
	})
})
