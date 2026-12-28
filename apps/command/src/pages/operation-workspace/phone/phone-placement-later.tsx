import { Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { usePhoneMap } from './use-phone-map'

// Placing an image means dragging it at the mouse: not something a finger
// does well. On a phone, its form offers to save the new image where it stands, so the file is
// kept, and to finish with « Re-caler » on a wider screen.
export function PhonePlacementLater({ saving, onSave }: { saving: boolean; onSave: () => void }) {
	const { t } = useTranslation()
	if (!usePhoneMap()) return null
	return (
		<Button
			type="button"
			variant="outline"
			className="h-auto min-h-11 w-full justify-start py-2 text-left text-base whitespace-normal"
			title={t('workspace.phone.layers.placeLaterTip')}
			disabled={saving}
			onClick={onSave}
		>
			<Monitor />
			{t('workspace.phone.layers.placeLater')}
		</Button>
	)
}
