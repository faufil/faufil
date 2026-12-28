// The shared "log this native-module failure once, not on every call"
// shape that compass-heading.ts, keep-awake.ts and notify-kit-provider.ts each
// need: a wrapped native module toggles or gets called far more often than a
// diagnostic log should repeat once its absence is already known.
export function warnOnce(prefix: string): (context: string, error?: unknown) => void {
	const warned = new Set<string>()
	return (context, error) => {
		if (warned.has(context)) return
		warned.add(context)
		if (error === undefined) {
			console.warn(`[${prefix}] ${context}`)
		} else {
			console.warn(`[${prefix}] ${context}`, error)
		}
	}
}
