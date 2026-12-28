// Initials for the identity avatar (colored circle + initials), the field
// app's stand-in for a real profile photo (no App Terrain surface reads
// `session.user.image`). Same rule as apps/command's user-menu.tsx: first + last
// word's first letter, or just the first for a single word. Extracted from
// ProfileScreen so the empty OperationPicker screen reuses the exact same rule
// rather than a second copy, and so it's unit-tested once.
export function getInitials(name: string): string {
	const parts = name.trim().split(/\s+/)
	const initials = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : [parts[0]]
	return initials
		.map((part) => part?.[0] ?? '')
		.join('')
		.toUpperCase()
}
