import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import type { LayerImportApiError } from '@/lib/layer-import-api'

import { StorageLimitError } from './storage-limit-error'

// Maquette 13 — what the wizard says when a source cannot be read: one card per
// failure, each with the next thing to do. Nothing was added to the Operation.
export interface ImportErrorActions {
	onClose: () => void
	onPickFile: () => void
	onEditAddress: () => void
	onRetry: () => void
}

export function ImportErrorPane({
	error,
	fileName,
	address,
	actions,
}: {
	error: LayerImportApiError
	fileName: string | null
	// The address that was refused, when the source was an address.
	address: string | null
	actions: ImportErrorActions
}) {
	const { t } = useTranslation()
	if (error.code === 'storage-limit')
		return <StorageLimitError {...{ error, fileName, address, actions }} />
	const name = fileName ?? address ?? ''
	const key = `workspace.layersPanel.importWizard.errors.${error.code}`
	const known = error.code !== 'unknown'
	// « Fichier illisible » is for a file dropped; an address has its own wording where it differs.
	const title = t(`${key}.${address ? 'titleAddress' : 'title'}`, {
		defaultValue: t(`${key}.title`, {
			defaultValue: t('workspace.layersPanel.importWizard.errors.unknown.title'),
		}),
	})
	const body = t(known ? `${key}.body` : 'workspace.layersPanel.importWizard.errors.unknown.body', {
		name,
		defaultValue: t('workspace.layersPanel.importWizard.errors.unknown.body', { name }),
	})

	return (
		<div className="flex flex-col gap-4" data-testid="import-error" role="alert">
			<h3 className="text-base font-semibold">{title}</h3>
			<p className="text-sm">{body}</p>
			{error.code === 'unknown-layer' && error.message !== error.code && (
				<code className="rounded-md bg-muted px-3 py-2 text-xs break-words">{error.message}</code>
			)}
			{error.code === 'address-refused' && address && (
				<code className="rounded-md bg-muted px-3 py-2 text-xs break-all">{address}</code>
			)}
			<p className="text-sm text-muted-foreground">
				{t(`${key}.${address ? 'hintAddress' : 'hint'}`, {
					defaultValue: t(`${key}.hint`, {
						defaultValue: t('workspace.layersPanel.importWizard.errors.unknown.hint'),
					}),
				})}
			</p>
			<div className="flex flex-wrap justify-end gap-2">
				<ErrorButtons error={error} fileName={fileName} actions={actions} />
			</div>
		</div>
	)
}

function ErrorButtons({
	error,
	fileName,
	actions,
}: {
	error: LayerImportApiError
	fileName: string | null
	actions: ImportErrorActions
}) {
	const { t } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard.errors.buttons'
	if (error.code === 'address-refused') {
		return (
			<>
				<Button type="button" variant="outline" onClick={actions.onEditAddress}>
					{t(`${prefix}.editAddress`)}
				</Button>
				<Button type="button" onClick={actions.onPickFile}>
					{t(`${prefix}.importFile`)}
				</Button>
			</>
		)
	}
	if (error.code === 'timeout') {
		return (
			<>
				<Button type="button" variant="outline" onClick={actions.onClose}>
					{t('common.close')}
				</Button>
				<Button type="button" onClick={actions.onRetry}>
					{t(`${prefix}.retry`)}
				</Button>
			</>
		)
	}
	if (error.code === 'unknown-projection') {
		return (
			<>
				<Button type="button" variant="outline" onClick={actions.onClose}>
					{t('common.close')}
				</Button>
				<Button type="button" onClick={actions.onPickFile}>
					{t(`${prefix}.otherFile`)}
				</Button>
			</>
		)
	}
	return (
		<>
			<Button type="button" variant="outline" onClick={actions.onClose}>
				{t('common.close')}
			</Button>
			<Button type="button" onClick={fileName ? actions.onPickFile : actions.onEditAddress}>
				{t(fileName ? `${prefix}.otherFile` : `${prefix}.editAddress`)}
			</Button>
		</>
	)
}
