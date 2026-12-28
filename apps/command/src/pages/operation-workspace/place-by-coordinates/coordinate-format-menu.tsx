import { COORDINATE_FORMATS, formatCoordinates } from '@faufil/domain'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { FormatChoice } from './place-by-coordinates-model'

// The point every example is written for (screen 10-bis of docs/design-refs/2322-sms).
const EXAMPLE = { lat: 44.73912, lon: 5.4221 }
const CHOICES: FormatChoice[] = ['auto', ...COORDINATE_FORMATS]

function example(choice: FormatChoice, autoHint: string): string {
	if (choice === 'auto') return autoHint
	const written = formatCoordinates(EXAMPLE.lat, EXAMPLE.lon, choice)
	return written.ok ? written.text : ''
}

// « Format » : Automatique reads every format; any other imposes one.
export function CoordinateFormatMenu({
	value,
	onChange,
}: {
	value: FormatChoice
	onChange: (value: FormatChoice) => void
}) {
	const { t } = useTranslation()
	const label = (key: string) => t(`workspace.equipes.byCoordinates.${key}`)
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="outline" className="h-10 justify-between gap-2 font-normal">
					<span>
						<span className="text-muted-foreground">{label('format')}</span>{' '}
						{label(`formats.${value}`)}
					</span>
					<ChevronDown aria-hidden="true" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-72">
				<DropdownMenuRadioGroup
					value={value}
					onValueChange={(next) => onChange(next as FormatChoice)}
				>
					{CHOICES.map((choice) => (
						<DropdownMenuRadioItem key={choice} value={choice} className="items-start">
							<span className="flex flex-col">
								<span className="font-medium">{label(`formats.${choice}`)}</span>
								<span className="text-xs text-muted-foreground">
									{example(choice, label('autoHint'))}
								</span>
							</span>
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
