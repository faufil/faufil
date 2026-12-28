import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { chooseLanguage } from '@/lib/choose-language'

export const LANGUAGES = [
	{ code: 'fr', label: 'Français' },
	{ code: 'en', label: 'English' },
] as const

export function LanguageSwitcher() {
	const { i18n, t } = useTranslation()

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="ghost" size="icon" aria-label={t('nav.language')}>
					<Languages />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				{LANGUAGES.map((language) => (
					<DropdownMenuItem
						key={language.code}
						data-active={i18n.language === language.code}
						onSelect={() => chooseLanguage(i18n, language.code)}
					>
						{language.label}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
