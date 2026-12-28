import { type OperationExportData, operationExportDataSchema } from '@faufil/domain'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { analytics } from '@/lib/analytics'
import { OPERATION_EXPORT_ACTION } from '@/lib/analytics-events'
import {
	type OperationExportRefusal,
	checkOperationExport,
	operationExportUrl,
	startBrowserDownload,
} from '@/lib/operation-export-api'

// The form of « Exporter… »: the Operation's zip, data to tick.
const EXPORTABLE_DATA = operationExportDataSchema.options

// File formats: names of standards, the same in every language.
const FORMATS: Record<OperationExportData, string> = {
	traces: 'GPX, GeoJSON',
	poi: 'KML, GeoJSON',
	zones: 'KML, GeoJSON',
	positions: 'CSV',
	affectations: 'CSV',
	depeches: 'CSV',
}

// Also drawn inside the deletion dialog, « Exporter avant de supprimer »: there
// `onBack` takes Cancel and the started download back to the deletion.
export function OperationExportForm({
	operationId,
	onStarted,
	onBack,
}: { operationId: string; onStarted: () => void; onBack?: () => void }) {
	const { t } = useTranslation()
	const [selected, setSelected] = useState<Set<OperationExportData>>(() => new Set(EXPORTABLE_DATA))
	const [names, setNames] = useState(false)
	const [refusal, setRefusal] = useState<OperationExportRefusal | null>(null)
	const [pending, setPending] = useState(false)

	function toggle(item: OperationExportData, checked: boolean) {
		setSelected((current) => {
			const next = new Set(current)
			if (checked) next.add(item)
			else next.delete(item)
			return next
		})
	}

	async function submit(event: FormEvent) {
		event.preventDefault()
		const data = EXPORTABLE_DATA.filter((item) => selected.has(item))
		if (data.length === 0 || pending) return
		setPending(true)
		setRefusal(null)
		const refused = await checkOperationExport(operationId, data, names)
		setPending(false)
		if (refused) {
			setRefusal(refused)
			return
		}
		startBrowserDownload(operationExportUrl(operationId, data, names))
		analytics.trackAction(OPERATION_EXPORT_ACTION)
		onStarted()
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-4">
			<DialogHeader>
				<DialogTitle>{t('workspace.parametres.export.title')}</DialogTitle>
			</DialogHeader>
			<fieldset className="flex flex-col gap-2.5">
				<legend className="sr-only">{t('workspace.parametres.export.dataLegend')}</legend>
				{EXPORTABLE_DATA.map((item) => (
					<label key={item} className="flex items-center gap-2.5 text-sm">
						<input
							type="checkbox"
							className="size-4 rounded border-input accent-primary"
							checked={selected.has(item)}
							onChange={(event) => toggle(item, event.target.checked)}
						/>
						<span>{t(`workspace.parametres.export.data.${item}`)}</span>
						<span className="text-xs text-muted-foreground">{FORMATS[item]}</span>
					</label>
				))}
			</fieldset>
			<label className="flex items-center gap-2.5 border-t pt-4 text-sm">
				<input
					type="checkbox"
					className="size-4 rounded border-input accent-primary"
					checked={names}
					onChange={(event) => setNames(event.target.checked)}
				/>
				{t('workspace.parametres.export.names')}
			</label>
			{refusal && (
				<Alert variant="destructive">{t(`workspace.parametres.export.refused.${refusal}`)}</Alert>
			)}
			<DialogFooter>
				{onBack ? (
					<Button type="button" variant="outline" onClick={onBack}>
						{t('common.cancel')}
					</Button>
				) : (
					<DialogClose asChild>
						<Button type="button" variant="outline">
							{t('common.cancel')}
						</Button>
					</DialogClose>
				)}
				<Button type="submit" disabled={selected.size === 0 || pending}>
					{t('workspace.parametres.export.submit')}
				</Button>
			</DialogFooter>
		</form>
	)
}
