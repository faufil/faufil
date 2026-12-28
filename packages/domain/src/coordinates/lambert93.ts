// Lambert 93 (EPSG:2154), the conformal conic projection of RGF93 on GRS80, with its
// two standard parallels at 44° and 49° N (IGN, NTG_71).
// RGF93 and WGS84 agree to a few centimetres for this use: no datum shift.

import type { GeoPoint } from '../geo'
import { toDegrees, toRadians } from './angles'

const A = 6_378_137
const F = 1 / 298.257222101
const E = Math.sqrt(F * (2 - F))
const LON0 = 3
const LAT0 = 46.5
const X0 = 700_000
const Y0 = 6_600_000

const m = (φ: number) => Math.cos(φ) / Math.sqrt(1 - (E * Math.sin(φ)) ** 2)
const t = (φ: number) =>
	Math.tan(Math.PI / 4 - φ / 2) / ((1 - E * Math.sin(φ)) / (1 + E * Math.sin(φ))) ** (E / 2)

const φ1 = toRadians(44)
const φ2 = toRadians(49)
const CONE = (Math.log(m(φ1)) - Math.log(m(φ2))) / (Math.log(t(φ1)) - Math.log(t(φ2)))
const SCALE = (A * m(φ1)) / (CONE * t(φ1) ** CONE)
const RHO0 = SCALE * t(toRadians(LAT0)) ** CONE

export function toLambert93(lat: number, lon: number): { x: number; y: number } {
	const ρ = SCALE * t(toRadians(lat)) ** CONE
	const θ = CONE * toRadians(lon - LON0)
	return { x: X0 + ρ * Math.sin(θ), y: Y0 + RHO0 - ρ * Math.cos(θ) }
}

export function fromLambert93(x: number, y: number): GeoPoint {
	const dx = x - X0
	const dy = RHO0 - (y - Y0)
	const ρ = Math.hypot(dx, dy)
	const tp = (ρ / SCALE) ** (1 / CONE)
	let φ = Math.PI / 2 - 2 * Math.atan(tp)
	for (let i = 0; i < 20; i++) {
		const next =
			Math.PI / 2 - 2 * Math.atan(tp * ((1 - E * Math.sin(φ)) / (1 + E * Math.sin(φ))) ** (E / 2))
		const done = Math.abs(next - φ) < 1e-13
		φ = next
		if (done) break
	}
	return { lat: toDegrees(φ), lon: LON0 + toDegrees(Math.atan2(dx, dy) / CONE) }
}
