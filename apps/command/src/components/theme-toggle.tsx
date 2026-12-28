import { Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useTheme } from '@/lib/use-theme'

export function ThemeToggle() {
	const { theme, toggleTheme } = useTheme()
	const { t } = useTranslation()

	return (
		<Button variant="ghost" size="icon" aria-label={t('nav.toggleTheme')} onClick={toggleTheme}>
			{theme === 'dark' ? <Sun /> : <Moon />}
		</Button>
	)
}
