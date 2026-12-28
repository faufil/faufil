import { haversineDistanceMeters } from './geo'
import type { OperationPerimeter } from './operation'

// A Périmètre's size, east-west by north-south, measured through its middle.
// Whole kilometres, one decimal under 10 km so a small one doesn't read « 0 × 0 km ». Both
// apps show it: Paramètres › Zone, the Périmètre frame, the « Carte hors ligne » line.
export function perimeterSizeKm(perimeter: OperationPerimeter): { width: number; height: number } {
	const midLat = (perimeter.north + perimeter.south) / 2
	const midLon = (perimeter.east + perimeter.west) / 2
	const width = haversineDistanceMeters(
		{ lat: midLat, lon: perimeter.west },
		{ lat: midLat, lon: perimeter.east },
	)
	const height = haversineDistanceMeters(
		{ lat: perimeter.south, lon: midLon },
		{ lat: perimeter.north, lon: midLon },
	)
	return { width: roundKm(width), height: roundKm(height) }
}

export function roundKm(meters: number): number {
	const km = meters / 1000
	return km < 10 ? Math.round(km * 10) / 10 : Math.round(km)
}
