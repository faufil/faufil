import { isThirdPartyBasemap } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import type { MapStyleId } from '../lib/map-styles'
import { fontSize, themedStyles } from '../theme'
import { Text } from './Text'

// « En ligne » under a basemap the server does not serve itself. Only
// said when the server serves its own style: otherwise every basemap is online.
export function BasemapOnlineTag({
	styleId,
	availability,
}: { styleId: MapStyleId; availability: { hasInstanceStyle?: boolean } }) {
	const { t } = useTranslation()
	const styles = useStyles()
	if (!isThirdPartyBasemap(styleId, availability.hasInstanceStyle ?? false)) return null
	return (
		<Text style={styles.tag} numberOfLines={1}>
			{t('field.map.basemapOnline')}
		</Text>
	)
}

const useStyles = themedStyles((colors) => ({
	tag: { marginTop: -4, fontSize: fontSize.xs, lineHeight: 16, color: colors.mutedForeground },
}))
