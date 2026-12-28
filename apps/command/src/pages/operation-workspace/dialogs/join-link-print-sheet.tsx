import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

export interface JoinLinkSheetDetails {
	operationName: string
	organizationName: string | null
	roleLabel: string
}

// Only mounted while a "QR code prêt" dialog is open, so the A4 page size and
// the rule hiding the rest of the app apply to this print and no other.
const PRINT_STYLE = `@media print {
	@page { size: A4 portrait; margin: 15mm; }
	html, body { background: white !important; }
	body > :not(.join-link-print-sheet) { display: none !important; }
}`

// "Imprimer": one A4 page with the operation name, the instruction to
// scan, the QR code (13 cm, the issue asks for 12 at least), the Organization,
// the role and how long it stays valid. Nothing else from the app is printed.
// `window.print()` and this stylesheet, no dependency.
export function JoinLinkPrintSheet({
	qrImage,
	details,
}: {
	qrImage: string
	details: JoinLinkSheetDetails
}) {
	const { t } = useTranslation()

	return createPortal(
		<div
			data-testid="join-link-print-sheet"
			className="join-link-print-sheet hidden flex-col items-center gap-[8mm] bg-white text-center text-black print:flex"
		>
			<style>{PRINT_STYLE}</style>
			<h1 className="text-[28pt] font-semibold leading-tight">{details.operationName}</h1>
			<p className="text-[18pt]">{t('operationJoinLinks.ready.scan')}</p>
			<img src={qrImage} alt={t('operationJoinLinks.qrAlt')} className="size-[13cm]" />
			<div className="flex flex-col gap-[2mm] text-[16pt]">
				{details.organizationName && <p>{details.organizationName}</p>}
				<p>{details.roleLabel}</p>
				<p>{t('operationJoinLinks.ready.validUntilClose')}</p>
			</div>
		</div>,
		document.body,
	)
}
