import { Plus, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { LayerDrawTool } from '../use-layer-workspace'

const DRAW_ENTRIES: { tool: LayerDrawTool; key: string }[] = [
	{ tool: 'Point', key: 'addDrawPoint' },
	{ tool: 'LineString', key: 'addDrawLine' },
	{ tool: 'Polygon', key: 'addDrawPolygon' },
]

// The panel header: « Importer » and the « Ajouter » menu (new Calque, catalog,
// and the three drawing tools). The catalog is open to an Éditeur
// too: it offers them the sources the server reads, not the tiles.
export function HeaderActions({
	onImport,
	onCatalog,
	onAddLayer,
	onDraw,
}: {
	onImport: () => void
	onCatalog: () => void
	onAddLayer: () => void
	onDraw: (tool: LayerDrawTool) => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex gap-2">
			<Button type="button" variant="outline" size="sm" onClick={onImport}>
				<Upload className="size-4" />
				{t('workspace.layersPanel.import')}
			</Button>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button type="button" size="sm">
						<Plus className="size-4" />
						{t('workspace.layersPanel.add')}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onSelect={onAddLayer}>
						{t('workspace.layersPanel.addLayer')}
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={onCatalog}>
						{t('workspace.layersPanel.empty.catalog')}
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					{DRAW_ENTRIES.map(({ tool, key }) => (
						<DropdownMenuItem key={tool} onSelect={() => onDraw(tool)}>
							{t(`workspace.layersPanel.menu.${key}`)}
						</DropdownMenuItem>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	)
}
