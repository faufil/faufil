// The beacon gives its battery in millivolts, the screen shows a percentage too.
// An estimate: a single lithium cell under a light load, read along its usual discharge curve.
const CURVE: readonly [millivolts: number, percent: number][] = [
	[4200, 100],
	[4100, 90],
	[4000, 80],
	[3900, 65],
	[3800, 50],
	[3700, 30],
	[3600, 15],
	[3500, 7],
	[3400, 3],
	[3300, 0],
]

export function estimateBatteryPercent(millivolts: number): number {
	const [top, bottom] = [CURVE[0], CURVE[CURVE.length - 1]]
	if (millivolts >= top[0]) return top[1]
	if (millivolts <= bottom[0]) return bottom[1]
	const upper = CURVE.findIndex(([mv]) => mv <= millivolts) - 1
	const [highMv, highPct] = CURVE[upper]
	const [lowMv, lowPct] = CURVE[upper + 1]
	return Math.round(lowPct + ((millivolts - lowMv) * (highPct - lowPct)) / (highMv - lowMv))
}
