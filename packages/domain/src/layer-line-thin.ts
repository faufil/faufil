// A line with more vertices than an Objet de calque holds (a GPS track records a point
// a second) is thinned to that many, keeping its shape: the vertices that a
// Douglas-Peucker pass would keep longest, endpoints always.

type Position = [number, number]

// Distance from `p` to the segment [a, b], in degrees with longitude scaled to the
// latitude, which is enough to rank vertices of a single line.
function segmentDistance(p: Position, a: Position, b: Position, scale: number): number {
	const ax = a[0] * scale
	const bx = b[0] * scale
	const px = p[0] * scale
	const dx = bx - ax
	const dy = b[1] - a[1]
	const length = dx * dx + dy * dy
	const t =
		length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (p[1] - a[1]) * dy) / length))
	const x = ax + t * dx - px
	const y = a[1] + t * dy - p[1]
	return Math.sqrt(x * x + y * y)
}

// For each vertex, the tolerance under which Douglas-Peucker keeps it. A vertex never
// ranks above the one that split its range, so keeping the highest ranks keeps a valid
// Douglas-Peucker result.
function significance(line: Position[]): number[] {
	const ranks = new Array<number>(line.length).fill(0)
	ranks[0] = Number.POSITIVE_INFINITY
	ranks[line.length - 1] = Number.POSITIVE_INFINITY
	const middle = line[Math.floor(line.length / 2)] as Position
	const scale = Math.cos((middle[1] * Math.PI) / 180)
	const stack: [number, number, number][] = [[0, line.length - 1, Number.POSITIVE_INFINITY]]
	while (stack.length > 0) {
		const [first, last, ceiling] = stack.pop() as [number, number, number]
		let farthest = -1
		let distance = -1
		for (let i = first + 1; i < last; i++) {
			const d = segmentDistance(
				line[i] as Position,
				line[first] as Position,
				line[last] as Position,
				scale,
			)
			if (d > distance) {
				distance = d
				farthest = i
			}
		}
		// Nothing strays from the segment: every vertex between keeps rank 0.
		if (farthest < 0 || distance === 0) continue
		const rank = Math.min(distance, ceiling)
		ranks[farthest] = rank
		stack.push([first, farthest, rank], [farthest, last, rank])
	}
	return ranks
}

export function thinLine(line: Position[], max: number): Position[] {
	if (line.length <= max) return line
	const ranks = significance(line)
	const kept = ranks
		.map((rank, index) => ({ rank, index }))
		.sort((a, b) => b.rank - a.rank || a.index - b.index)
		.slice(0, max)
		.map((entry) => entry.index)
		.sort((a, b) => a - b)
	return kept.map((index) => line[index] as Position)
}
