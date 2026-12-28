import { buildFieldAppInstallUrl } from '@faufil/domain'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

// The copy-link + QR affordance for field.faufil.org/install, dropped
// into every surface where a coordinator brings someone in (Organization
// Members panel, Operation Join Link section) so they never have to know the
// URL by heart — the runbook (docs/beta/accueil-testeur.md) already assumed
// they would, and App PC gave them nothing to actually show. Same copy/QR
// idiom as ActivePublicLinkRow (public-link-dialogs.tsx) and ActiveJoinLinkRow
// (join-link-dialogs.tsx) — inline component state, no shared hook exists yet
// for either, not worth introducing for a third caller here.
export function FieldAppInstallLink() {
	const { t } = useTranslation()
	const [copied, setCopied] = useState(false)
	const [showQr, setShowQr] = useState(false)
	const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)

	const url = buildFieldAppInstallUrl()

	useEffect(() => {
		if (!showQr) return
		QRCode.toDataURL(url).then(setQrDataUrl)
	}, [showQr, url])

	function handleCopy() {
		void navigator.clipboard.writeText(url).then(() => {
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		})
	}

	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-center gap-2">
				<Button size="sm" variant="outline" onClick={handleCopy}>
					{copied ? t('fieldAppInstallLink.copied') : t('fieldAppInstallLink.copyLink')}
				</Button>
				<Button size="sm" variant="outline" onClick={() => setShowQr((v) => !v)}>
					{t('fieldAppInstallLink.showQr')}
				</Button>
			</div>
			{showQr && qrDataUrl && (
				<img src={qrDataUrl} alt={t('fieldAppInstallLink.qrAlt')} className="size-40" />
			)}
		</div>
	)
}
