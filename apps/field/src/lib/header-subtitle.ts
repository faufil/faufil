import type { TFunction } from 'i18next'

import type { MainTabParamList } from '../navigation'

// The top bar's own subtitle: the caller's Operation Role label. None on
// « Moi », whose card already names the Moyen and its Team: the header keeps the Operation's
// name alone there.
export function resolveHeaderSubtitle(params: {
	t: TFunction
	activeTab: keyof MainTabParamList
	operationRole: string | null | undefined
}): string | undefined {
	const { t, activeTab, operationRole } = params
	if (activeTab === 'Me') return undefined
	return operationRole ? t(`common.role.${operationRole}`) : undefined
}
