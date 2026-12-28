import { Download } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Linking } from 'react-native'

import { type ServerProfile, useServerProfile } from '../lib/server-profile'
import { SettingsRow } from './SettingsRow'

// The Profil page of the instance's App Coordination, where a person downloads her
// own data (right of access). `requestOrigin` is that server's web origin, except on an
// off-grid box, where it is a stand-in and the phone has no web address to open: null.
export function coordinationProfileUrl(
	profile: Pick<ServerProfile, 'id' | 'requestOrigin'>,
): string | null {
	if (profile.id === 'offgrid') return null
	return `${profile.requestOrigin.replace(/\/+$/, '')}/profile`
}

// « Télécharger mes données », in « Compte et données »: the App Terrain has no zip of its
// own, it opens the App Coordination's.
export function MyDataRow() {
	const { t } = useTranslation()
	const { profile } = useServerProfile()
	const url = coordinationProfileUrl(profile)
	if (!url) return null
	return (
		<SettingsRow
			icon={Download}
			title={t('field.myData.entryPoint')}
			tone="primary"
			onPress={() => void Linking.openURL(url)}
		/>
	)
}
