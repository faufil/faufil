// Writes the simulated accelerometer series that both native detectors are tested on
// (MotionDetectorCheck.kt and MotionDetectorCheck.swift). Deterministic: run it again and
// the files come out identical. `node generate-series.mjs` from this folder.
//
// Format, one file per series:
//   # end <seconds>                 the timer keeps ticking until then, samples or not
//   # expect <state> <from> <to>    the state changes, in order, each inside its window
//   <t>,<x>,<y>,<z>                 seconds since start(), m/s² with gravity
import { writeFileSync } from 'node:fs'

const HZ = 10
const GRAVITY = [0.3, 0.2, 9.8]
const NOISE = 0.03

// A small LCG, so the series never depend on Math.random.
function random(seed) {
	let state = seed
	return () => {
		state = (state * 1103515245 + 12345) % 2147483648
		return (state + 0.5) / 2147483648
	}
}

function gaussian(next) {
	return Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next())
}

function rotateAroundX([x, y, z], degrees) {
	const a = (degrees * Math.PI) / 180
	return [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]
}

// `shape(t)` returns the acceleration without noise, or null where no sample arrives.
function series(name, { end, expect, shape, seed }) {
	const next = random(seed)
	const lines = [
		`# end ${end}`,
		...expect.map(([state, from, to]) => `# expect ${state} ${from} ${to}`),
	]
	for (let i = 1; i <= end * HZ; i++) {
		const t = i / HZ
		const value = shape(t)
		if (!value) continue
		const noisy = value.map((axis) => axis + NOISE * gaussian(next))
		lines.push([t.toFixed(1), ...noisy.map((axis) => axis.toFixed(3))].join(','))
	}
	writeFileSync(new URL(`series/${name}.csv`, import.meta.url), `${lines.join('\n')}\n`)
}

const still = () => GRAVITY

series('immobile', {
	seed: 1,
	end: 180,
	expect: [['still', 59.9, 61]],
	shape: still,
})

series('marche', {
	seed: 2,
	end: 200,
	expect: [
		['still', 59.9, 61],
		['moving', 80, 82],
		['still', 169, 176],
	],
	shape: (t) => {
		if (t <= 80 || t > 110) return GRAVITY
		const step = 2 * Math.PI * (t - 80)
		return [
			GRAVITY[0] + 1.2 * Math.sin(step * 1.0),
			GRAVITY[1] + 0.8 * Math.cos(step * 0.9),
			GRAVITY[2] + 2.5 * Math.sin(step * 1.8),
		]
	},
})

series('petit-geste', {
	seed: 3,
	end: 200,
	expect: [
		['still', 59.9, 61],
		['moving', 80, 82],
		['still', 140, 145],
	],
	shape: (t) => {
		if (t <= 80 || t > 81.2) return GRAVITY
		return [GRAVITY[0] + 1.5 * Math.sin(2 * Math.PI * 2 * (t - 80)), GRAVITY[1], GRAVITY[2]]
	},
})

// 0.3°/s for 80 s, 24° in all: too slow for the variation, caught by the orientation. It
// counts in steps of `orientationDegrees`, so the end of a turn shorter than a step is not
// a movement: stillness comes back 60 s after the last full step, before 160 + 60 s.
series('rotation-lente', {
	seed: 4,
	end: 300,
	expect: [
		['still', 59.9, 61],
		['moving', 80, 126],
		['still', 180, 225],
	],
	shape: (t) => rotateAroundX(GRAVITY, 0.3 * Math.min(Math.max(t - 80, 0), 80)),
})

// One sample of 30 m/s², as when the table is knocked: not a movement.
series('choc-isole', {
	seed: 5,
	end: 200,
	expect: [['still', 59.9, 61]],
	shape: (t) => (Math.abs(t - 80) < 0.01 ? [GRAVITY[0], GRAVITY[1], 30] : GRAVITY),
})

// 40 s with no sample: unavailable, then stillness counts again from the first new sample.
series('trou', {
	seed: 6,
	end: 150,
	expect: [
		['still', 59.9, 61],
		['unavailable', 89.9, 91.5],
		['moving', 110, 110.2],
	],
	shape: (t) => (t > 70 && t <= 110 ? null : GRAVITY),
})
