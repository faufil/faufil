// Attributes are stored as text, without their original type. An
// attribute whose every value in the exported Calque is a number written the
// way JSON writes it goes out as a number, so 60 imported comes back as 60.
// « 01000 », « 1e5 », « 12.50 » or an empty value keep the attribute as text:
// turning them into numbers would change them on the way back in. An Objet
// without the attribute does not count.

interface WithAttributes {
	properties: Record<string, string>
}

type WithTypedAttributes<T> = Omit<T, 'properties'> & {
	properties: Record<string, string | number>
}

function isPlainNumber(value: string): boolean {
	return /^-?(0|[1-9]\d*)(\.\d+)?$/.test(value) && String(Number(value)) === value
}

function numericKeys(features: readonly WithAttributes[]): Set<string> {
	const keys = new Set(features.flatMap((feature) => Object.keys(feature.properties)))
	for (const feature of features) {
		for (const [key, value] of Object.entries(feature.properties)) {
			if (!isPlainNumber(value)) keys.delete(key)
		}
	}
	return keys
}

// The same features, with the numeric attributes of the whole set as numbers.
export function withNumericAttributes<T extends WithAttributes>(
	features: readonly T[],
): WithTypedAttributes<T>[] {
	const numeric = numericKeys(features)
	return features.map((feature) => ({
		...feature,
		properties: Object.fromEntries(
			Object.entries(feature.properties).map(([key, value]) => [
				key,
				numeric.has(key) ? Number(value) : value,
			]),
		),
	}))
}
