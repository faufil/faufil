import { Download } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'

import { OperationExportForm } from './operation-export-form'

// The « Données » card of Paramètres › Général. `canExport` is the right to
// manage the Operation (Admin and Éditeur), whatever its state, closed included.
export function OperationDataCard({
	operationId,
	canExport,
}: { operationId: string; canExport: boolean }) {
	const { t } = useTranslation()
	if (!canExport) return null
	return (
		<Card>
			<CardContent className="flex items-center justify-between gap-4">
				<CardTitle>{t('workspace.parametres.export.cardTitle')}</CardTitle>
				<OperationExportDialog operationId={operationId} />
			</CardContent>
		</Card>
	)
}

// « Exporter… » in Paramètres › Général: the Operation's zip, data to tick. The
// dialog's content mounts on each opening, so every box starts again from its default:
// all data ticked, names unticked.
export function OperationExportDialog({
	operationId,
	label,
}: { operationId: string; label?: string }) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button variant="outline">
					<Download aria-hidden="true" />
					{label ?? t('workspace.parametres.export.open')}
				</Button>
			</DialogTrigger>
			<DialogContent aria-describedby={undefined}>
				<OperationExportForm operationId={operationId} onStarted={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	)
}
