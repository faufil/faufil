import { buildOperationJoinLinkUrl } from '@faufil/domain'
import { Building2, Clock, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { FieldAppInstallLink } from '@/components/field-app-install-link'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { API_URL } from '@/lib/runtime-config'

import { useJoinLinkQrImage } from './join-link-qr'
import { JoinLinkReadyActions } from './join-link-ready-actions'
import type { JoinLinkRow } from './rows'

// "QR code prêt": the Join Link as a QR code, its role, Organization and actions.
// QR code, copy and print carry this API's address, for a phone on another server.
export function JoinLinkReadyDialog({
	link,
	organizationName,
	onOpenChange,
}: {
	link: JoinLinkRow | null
	organizationName: string | null
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const joinUrl = link ? buildOperationJoinLinkUrl(link.id, API_URL) : null
	const qrDataUrl = useJoinLinkQrImage(joinUrl)
	const roleLabel = link
		? t('operationJoinLinks.ready.role', { role: t(`operationMembers.role.${link.role}`) })
		: ''

	return (
		<Dialog open={link !== null} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{t('operationJoinLinks.ready.title')}</DialogTitle>
				</DialogHeader>
				{link && (
					<div className="flex min-w-0 flex-col gap-4 sm:flex-row">
						<div className="flex size-48 shrink-0 items-center justify-center rounded-lg border bg-white p-2">
							{qrDataUrl && (
								<img
									src={qrDataUrl}
									alt={t('operationJoinLinks.qrAlt')}
									className="size-full object-contain"
								/>
							)}
						</div>
						<div className="flex min-w-0 flex-1 flex-col gap-3">
							<p className="font-medium">{t('operationJoinLinks.ready.scan')}</p>
							<ul className="flex flex-col gap-1 text-sm text-muted-foreground">
								<li className="flex items-center gap-2">
									<User className="size-4" />
									{roleLabel}
								</li>
								{organizationName && (
									<li className="flex items-center gap-2">
										<Building2 className="size-4" />
										{organizationName}
									</li>
								)}
								<li className="flex items-center gap-2">
									<Clock className="size-4" />
									{t('operationJoinLinks.ready.validUntilClose')}
								</li>
							</ul>
							{joinUrl && (
								<JoinLinkReadyActions
									link={link}
									joinUrl={joinUrl}
									qrImage={qrDataUrl}
									organizationName={organizationName}
									roleLabel={roleLabel}
								/>
							)}
							<div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-sm">
								<span>{t('operationJoinLinks.ready.noApp')}</span>
								<FieldAppInstallLink />
							</div>
						</div>
					</div>
				)}
				<DialogFooter>
					<Button onClick={() => onOpenChange(false)}>{t('operationJoinLinks.ready.done')}</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
