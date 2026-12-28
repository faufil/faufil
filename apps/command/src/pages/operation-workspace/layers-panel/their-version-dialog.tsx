import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import type { FeatureDraft } from '@/lib/layer-tree/feature-draft'

// Maquette 13: the values someone else saved, which the user just overwrote.
export function TheirVersionDialog({
	theirVersion,
	onClose,
	onRestore,
}: {
	theirVersion: Partial<FeatureDraft> | null
	onClose: () => void
	onRestore: (values: Partial<FeatureDraft>) => void
}) {
	const { t } = useTranslation()
	return (
		<Dialog open={theirVersion !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('workspace.layerFeature.conflict.dialogTitle')}</DialogTitle>
					<DialogDescription>{t('workspace.layerFeature.conflict.dialogBody')}</DialogDescription>
				</DialogHeader>
				<dl className="flex flex-col gap-2 text-sm">
					{theirVersion?.name !== undefined && (
						<TheirField label={t('workspace.layerFeature.name')} value={theirVersion.name} />
					)}
					{theirVersion?.description !== undefined && (
						<TheirField
							label={t('workspace.layerFeature.description')}
							value={theirVersion.description}
						/>
					)}
					{theirVersion?.properties !== undefined && (
						<TheirField
							label={t('workspace.layerFeature.attributes')}
							value={Object.entries(theirVersion.properties)
								.map(([key, value]) => `${key} : ${value}`)
								.join('\n')}
						/>
					)}
				</dl>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onClose}>
						{t('workspace.layerFeature.conflict.close')}
					</Button>
					<Button type="button" onClick={() => theirVersion && onRestore(theirVersion)}>
						{t('workspace.layerFeature.conflict.restore')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function TheirField({ label, value }: { label: string; value: string }) {
	const { t } = useTranslation()
	return (
		<div>
			<dt className="text-xs text-muted-foreground">{label}</dt>
			<dd className="whitespace-pre-wrap">
				{value === '' ? t('workspace.layerFeature.conflict.empty') : value}
			</dd>
		</div>
	)
}
