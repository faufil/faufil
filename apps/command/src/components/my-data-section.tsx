import { Download } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AccountRow } from '@/components/account-section'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { MY_DATA_URL, checkMyData } from '@/lib/my-data-api'
import { startBrowserDownload } from '@/lib/operation-export-api'

// « Mes données »: the person downloads a zip of her own data (right of access,
// RGPD art. 15). Nothing to choose: everything is in it. A row of « Mes données ».
export function MyDataRow() {
	const { t } = useTranslation()
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string | null>(null)

	async function download() {
		setBusy(true)
		setError(null)
		const refused = await checkMyData()
		setBusy(false)
		if (refused === 'TOO_MANY_EXPORTS') setError(t('profile.myDataTooMany'))
		else if (refused) setError(t('profile.myDataFailed'))
		else startBrowserDownload(MY_DATA_URL)
	}

	return (
		<AccountRow
			label={t('profile.myDataDownload')}
			control={
				<Tooltip>
					<TooltipTrigger asChild>
						<Button variant="outline" size="sm" disabled={busy} onClick={download}>
							<Download aria-hidden="true" />
							{t('profile.myDataDownloadAction')}
						</Button>
					</TooltipTrigger>
					<TooltipContent>{t('profile.myDataHint')}</TooltipContent>
				</Tooltip>
			}
		>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
		</AccountRow>
	)
}
