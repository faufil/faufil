import { MapPin, Pencil, Pentagon, Spline } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenuItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'

// « Dessiner » in a Calque's row menu: the three tools, into that Calque.
// Split out of layer-row-menu.tsx.
export function DrawSubMenu({
	onDraw,
}: {
	onDraw: (action: 'drawPoint' | 'drawLine' | 'drawPolygon') => void
}) {
	const { t } = useTranslation()
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger>
				<Pencil className="size-4" />
				{t('workspace.layersPanel.menu.draw')}
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent>
				<DropdownMenuItem onSelect={() => onDraw('drawPoint')}>
					<MapPin className="size-4" />
					{t('workspace.layersPanel.menu.drawPoint')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => onDraw('drawLine')}>
					<Spline className="size-4" />
					{t('workspace.layersPanel.menu.drawLine')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => onDraw('drawPolygon')}>
					<Pentagon className="size-4" />
					{t('workspace.layersPanel.menu.drawPolygon')}
				</DropdownMenuItem>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	)
}
