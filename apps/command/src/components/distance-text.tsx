import { formatDistanceMeters } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

// A distance in the reader's language: « 1,2 km » in French, « 1.2 km » in English.
export function DistanceText({
	meters,
	className,
	prefix = '',
}: { meters: number; className?: string; prefix?: string }) {
	const { i18n } = useTranslation()
	return (
		<span className={className}>{`${prefix}${formatDistanceMeters(meters, i18n.language)}`}</span>
	)
}
