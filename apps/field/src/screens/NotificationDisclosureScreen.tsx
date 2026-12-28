import { useTranslation } from 'react-i18next'
import { DisclosureScreen } from '../components/DisclosureScreen'

interface Props {
	onAcknowledge: () => void
	// "Plus tard" — persists nothing; the disclosure comes back at the next useful
	// moment (the next time this screen mounts) rather than being remembered as
	// dismissed. See permission-disclosure-sequence.ts's own comment on why the pure
	// sequence function itself never remembers this.
	onLater: () => void
}

// The notifications half of the generalized explain-then-ask mechanism,
// rendered inline by MainTabsScreen once an Assignment is held, position is already
// acknowledged, and notifications are neither acknowledged nor already granted at the
// system level. Blocking, not routed — same precedent as LocationDisclosureScreen.
export function NotificationDisclosureScreen({ onAcknowledge, onLater }: Props) {
	const { t } = useTranslation()

	return (
		<DisclosureScreen
			title={t('field.notificationDisclosure.title')}
			body={t('field.notificationDisclosure.body')}
			continueLabel={t('field.notificationDisclosure.continue')}
			laterLabel={t('field.notificationDisclosure.later')}
			onContinue={onAcknowledge}
			onLater={onLater}
		/>
	)
}
