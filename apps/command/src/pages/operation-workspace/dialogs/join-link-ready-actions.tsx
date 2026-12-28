import { useQuery } from '@tanstack/react-query'
import { Copy, Maximize, Printer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

import { JoinLinkFullscreen } from './join-link-fullscreen'
import { JoinLinkPrintSheet } from './join-link-print-sheet'
import type { JoinLinkRow } from './rows'

// The "QR code prêt" buttons: "Plein écran", "Imprimer" and "Copier le
// lien". Rendered inside the dialog, so the full-screen view and the print sheet
// it mounts stay in the dialog's React tree (see join-link-fullscreen.tsx).
export function JoinLinkReadyActions({
	link,
	joinUrl,
	qrImage,
	organizationName,
	roleLabel,
}: {
	link: JoinLinkRow
	joinUrl: string
	qrImage: string | null
	organizationName: string | null
	roleLabel: string
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [copied, setCopied] = useState(false)
	const [fullscreen, setFullscreen] = useState(false)
	// Already cached by the workspace; only the name is needed, for full screen and print.
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: link.operationId }))
	const details = { operationName: operation?.name ?? '', organizationName, roleLabel }

	function handleCopy() {
		void navigator.clipboard.writeText(joinUrl).then(() => {
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		})
	}

	return (
		<div className="flex flex-wrap gap-2">
			<Button size="sm" variant="outline" disabled={!qrImage} onClick={() => setFullscreen(true)}>
				<Maximize />
				{t('operationJoinLinks.ready.fullscreen')}
			</Button>
			<Button size="sm" variant="outline" disabled={!qrImage} onClick={() => window.print()}>
				<Printer />
				{t('operationJoinLinks.ready.print')}
			</Button>
			<Button size="sm" variant="outline" onClick={handleCopy}>
				<Copy />
				{copied ? t('operationPublicLinks.linkCopied') : t('operationPublicLinks.copyLink')}
			</Button>
			{qrImage && <JoinLinkPrintSheet qrImage={qrImage} details={details} />}
			{fullscreen && qrImage && (
				<JoinLinkFullscreen
					qrImage={qrImage}
					details={details}
					onClose={() => setFullscreen(false)}
				/>
			)}
		</div>
	)
}
