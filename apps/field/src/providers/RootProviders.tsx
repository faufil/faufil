import type { i18n as I18nInstance } from 'i18next'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import {
	type ServerProfile,
	type ServerProfileContextValue,
	ServerProfileProvider,
	selectableProfiles,
} from '../lib/server-profile'
import type { ThemePreference } from '../lib/theme-preference'
import { AppearanceProvider } from '../theme/AppearanceProvider'

// `KeyboardProvider` mounted once at the root: MessagesScreen and the
// LoginScreen/ForgotPasswordScreen swap both need it as an ancestor. statusBarTranslucent/
// navigationBarTranslucent forced true: the insets never depend on edge-to-edge detection.
export function RootProviders({
	i18n,
	profile,
	offgridAddress,
	localAddress,
	customAddress,
	setProfile,
	themePreference,
	children,
}: {
	i18n: I18nInstance
	profile: ServerProfile
	offgridAddress: string
	localAddress: string
	customAddress: string
	setProfile: ServerProfileContextValue['setProfile']
	themePreference: ThemePreference
	children: ReactNode
}) {
	return (
		<KeyboardProvider statusBarTranslucent navigationBarTranslucent>
			<SafeAreaProvider>
				<I18nextProvider i18n={i18n}>
					<ServerProfileProvider
						value={{
							profile,
							availableProfiles: selectableProfiles(),
							offgridAddress,
							localAddress,
							customAddress,
							setProfile,
						}}
					>
						<AppearanceProvider initialPreference={themePreference}>{children}</AppearanceProvider>
					</ServerProfileProvider>
				</I18nextProvider>
			</SafeAreaProvider>
		</KeyboardProvider>
	)
}
