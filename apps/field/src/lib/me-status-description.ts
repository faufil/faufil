import type { AssetStatusCode } from '@faufil/domain'
import type { TFunction } from 'i18next'

// The line under the status on the Moi card. The two off-ramps always say why they
// matter; any other status says nothing when a destination card is shown below.
export function meStatusDescription(
	t: TFunction,
	code: AssetStatusCode | null,
	hasDestination: boolean,
): string {
	if (code === 'unavailable') return t('field.asset.card.pausedBody')
	if (code === 'out_of_service') return t('field.asset.status.descriptions.out_of_service')
	if (hasDestination || !code) return ''
	return t(`field.asset.status.descriptions.${code}`)
}
