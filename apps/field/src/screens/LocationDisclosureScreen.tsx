import { useTranslation } from 'react-i18next'
import { DisclosureScreen } from '../components/DisclosureScreen'

// Blocking, not routed, rendered inline by MainTabsScreen once an Assignment is
// held and this disclosure is still unacknowledged — ahead of, not instead of, the OS
// "Always allow" permission dialog itself (Play Store background location policy
// requires this distinct in-app step). Shown once per device (disclosure-acknowledgement.ts).
//
// The shell moved to the shared, charte-aligned `DisclosureScreen`; the copy did
// not — it's good and it engages the organization legally, so it stays exactly as
// first written. No "Plus tard": see DisclosureScreen's own comment on why one is deliberately
// not offered here.
export function LocationDisclosureScreen({ onAcknowledge }: { onAcknowledge: () => void }) {
	const { t } = useTranslation()

	return (
		<DisclosureScreen
			title={t('field.locationDisclosure.title')}
			body={t('field.locationDisclosure.body')}
			continueLabel={t('field.locationDisclosure.continue')}
			onContinue={onAcknowledge}
		/>
	)
}
