// Who a Suivi belongs to, and the line that says which phone it is, shared by the
// list of Suivis and the replay. A Tracker is (Opération, Moyen, User), the User being null
// for a beacon without a person.
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { deviceLine } from '@/lib/tracker-device'
import { useTRPC } from '@/lib/trpc'

export interface ReplayPerson {
	operationId: string
	assetId: string
	userId: string | null
}

export function useDeviceLine(userId: string | null): string | null {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data } = useQuery(trpc.instanceAdmin.getTrackerDevice.queryOptions({ userId }))
	return deviceLine(data, (version) => t('instanceAdmin.replay.appVersion', { version }))
}
