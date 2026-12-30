import { UserX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { useAssetLook } from './asset-look'

// « Sans utilisateur »: nobody is assigned to the Moyen. It follows from the Affectations
// alone, a beacon is not needed, so it changes as soon as someone is assigned or removed.

// False while the Moyen's look is unknown (outside Messages, or a Moyen not loaded yet).
export function useAssetHasNoUser(assetId: string | null | undefined): boolean {
	const look = useAssetLook(assetId)
	return look != null && look.crew.length === 0
}

// The pictogram and the words: line 2 of the card, the sheets.
export function NoUserLabel({ className, testId }: { className?: string; testId: string }) {
	const { t } = useTranslation()
	return (
		<span
			className={cn('flex items-center gap-1 whitespace-nowrap', className)}
			data-testid={testId}
		>
			<UserX className="size-[1.1em] shrink-0" aria-hidden />
			{t('workspace.moyenLine.noUser')}
		</span>
	)
}

// The compact row has no room for the words: the pictogram after the name, read aloud.
export function NoUserIcon() {
	const { t } = useTranslation()
	const label = t('workspace.moyenLine.noUser')
	return (
		<UserX
			data-testid="compact-no-user"
			role="img"
			aria-label={label}
			className="size-3 shrink-0 text-muted-foreground"
		>
			<title>{label}</title>
		</UserX>
	)
}

// Above the composer's field of a Moyen's fil. The message can still be sent.
export function ComposerNoUser({ assetId }: { assetId: string | null | undefined }) {
	const { t } = useTranslation()
	if (!useAssetHasNoUser(assetId)) return null
	return (
		<p
			data-testid="composer-no-user"
			className="flex items-center gap-2 rounded-t-[11px] bg-amber-100 px-3 py-2 text-sm text-amber-950 dark:bg-amber-900/50 dark:text-amber-50"
		>
			<UserX className="size-4 shrink-0" aria-hidden />
			<span>
				<strong className="font-semibold">{t('workspace.moyenLine.noUser')}.</strong>{' '}
				{t('workspace.messages.noUserNotice')}
			</span>
		</p>
	)
}
