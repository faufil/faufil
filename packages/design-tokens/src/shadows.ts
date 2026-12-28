// React Native has no CSS box-shadow: iOS reads shadowColor/shadowOffset/
// shadowOpacity/shadowRadius, Android reads elevation instead — a different
// enough shape from apps/command's --shadow-sm/md/lg (index.css, @theme
// inline) that there's no meaningful automated sync test between the two,
// unlike the other scales in this package. Approximates the same sm/md/lg
// growth (offset/blur/opacity) rather than an exact port.
export const shadow = {
	sm: {
		shadowColor: '#000',
		shadowOffset: { width: 0, height: 1 },
		shadowOpacity: 0.06,
		shadowRadius: 2,
		elevation: 1,
	},
	md: {
		shadowColor: '#000',
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 12,
		elevation: 4,
	},
	lg: {
		shadowColor: '#000',
		shadowOffset: { width: 0, height: 12 },
		shadowOpacity: 0.12,
		shadowRadius: 32,
		elevation: 12,
	},
} as const
