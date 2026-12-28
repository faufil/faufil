import { MoreHorizontal, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import type { LayersPanelHeaderProps } from '../layers-panel/layers-panel-header'
import { ReadOnlyNotice } from '../layers-panel/layers-panel-parts'
import type { LayerDrawTool } from '../use-layer-workspace'
import { useOperationWorkspace } from '../workspace-context'
import { PHONE_MENU_CLASS } from './phone-menu-class'

const DRAW_ENTRIES: { tool: LayerDrawTool; key: string }[] = [
	{ tool: 'Point', key: 'addDrawPoint' },
	{ tool: 'LineString', key: 'addDrawLine' },
	{ tool: 'Polygon', key: 'addDrawPolygon' },
]

// The top of the Calques tab on a phone (maquette 12): the title and one
// « Ajouter » menu that holds the desktop's « Importer », catalog, new Calque and drawing tools.
// The search opens from its button, and a drawing lowers the panel to show the map.
export function PhoneLayersHeader(props: LayersPanelHeaderProps) {
	const { t } = useTranslation()
	const { phoneSheet } = useOperationWorkspace()
	const { canEdit, isEmpty, query } = props
	const [searching, setSearching] = useState(query !== '')
	const searchLabel = t('workspace.layersPanel.searchPlaceholder')

	function draw(tool: LayerDrawTool) {
		phoneSheet.setSheetHeight('low')
		props.onDraw(tool)
	}

	return (
		<div className="flex shrink-0 flex-col gap-2 border-b px-4 pb-3">
			<div className="flex items-center gap-1">
				<h3 className="mr-auto text-xl font-semibold">{t('workspace.layersPanel.title')}</h3>
				{!isEmpty && (
					<Button
						variant="ghost"
						size="icon"
						className={cn('size-11', searching && 'bg-accent')}
						aria-label={searchLabel}
						title={searchLabel}
						aria-pressed={searching}
						onClick={() => {
							if (searching) props.onQueryChange('')
							setSearching(!searching)
						}}
					>
						<Search />
					</Button>
				)}
				{!isEmpty && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								variant="ghost"
								size="icon"
								className="size-11"
								aria-label={t('workspace.layersPanel.menuTop')}
							>
								<MoreHorizontal />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className={PHONE_MENU_CLASS}>
							<DropdownMenuItem disabled={!props.hasLocalChoices} onSelect={props.onReset}>
								{t('workspace.layersPanel.resetDefault')}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				)}
				{canEdit && !isEmpty && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button className="h-11 px-4 text-base">
								<Plus />
								{t('workspace.layersPanel.add')}
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className={PHONE_MENU_CLASS}>
							<DropdownMenuItem onSelect={props.onImport}>
								{t('workspace.layersPanel.empty.import')}
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={props.onCatalog}>
								{t('workspace.layersPanel.empty.catalog')}
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={props.onAddLayer}>
								{t('workspace.layersPanel.addLayer')}
							</DropdownMenuItem>
							<DropdownMenuSeparator />
							{DRAW_ENTRIES.map(({ tool, key }) => (
								<DropdownMenuItem key={tool} onSelect={() => draw(tool)}>
									{t(`workspace.layersPanel.menu.${key}`)}
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</div>
			{!canEdit && <ReadOnlyNotice />}
			{searching && !isEmpty && (
				<Input
					autoFocus
					value={query}
					onChange={(event) => props.onQueryChange(event.target.value)}
					placeholder={searchLabel}
					aria-label={searchLabel}
					className="h-11 text-base"
				/>
			)}
		</div>
	)
}
