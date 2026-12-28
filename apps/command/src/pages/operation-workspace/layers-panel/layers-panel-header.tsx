import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'

import { PhoneLayersHeader } from '../phone/phone-layers-header'
import { usePhoneMap } from '../phone/use-phone-map'
import type { LayerDrawTool } from '../use-layer-workspace'
import { HeaderActions } from './layer-header-actions'
import { ReadOnlyNotice, ResetMenu } from './layers-panel-parts'

export interface LayersPanelHeaderProps {
	canEdit: boolean
	isEmpty: boolean
	hasLocalChoices: boolean
	query: string
	onQueryChange: (query: string) => void
	onReset: () => void
	onImport: () => void
	onCatalog: () => void
	onDraw: (tool: LayerDrawTool) => void
	onAddLayer: () => void
}

// The top of the Calques tab: its title, « Importer » and « Ajouter », the reset menu and the
// search. Split out of layers-panel.tsx, which hands a phone its own (maquette 12).
export function LayersPanelHeader(props: LayersPanelHeaderProps) {
	const { t } = useTranslation()
	const phone = usePhoneMap()
	if (phone) return <PhoneLayersHeader {...props} />
	const { canEdit, isEmpty, query } = props
	return (
		<div className="flex flex-col gap-2 border-b px-4 py-3">
			<div className="flex items-center justify-between gap-2">
				<h2 className="text-sm font-semibold">{t('workspace.layersPanel.title')}</h2>
				<div className="flex items-center gap-2">
					{canEdit && !isEmpty && (
						<HeaderActions
							onImport={props.onImport}
							onCatalog={props.onCatalog}
							onDraw={props.onDraw}
							onAddLayer={props.onAddLayer}
						/>
					)}
					{!isEmpty && (
						<ResetMenu hasLocalChoices={props.hasLocalChoices} onReset={props.onReset} />
					)}
				</div>
			</div>
			{!canEdit && <ReadOnlyNotice />}
			{!isEmpty && (
				<div className="relative">
					<Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
					<Input
						value={query}
						onChange={(event) => props.onQueryChange(event.target.value)}
						placeholder={t('workspace.layersPanel.searchPlaceholder')}
						aria-label={t('workspace.layersPanel.searchPlaceholder')}
						className="pl-8"
					/>
				</div>
			)}
		</div>
	)
}
