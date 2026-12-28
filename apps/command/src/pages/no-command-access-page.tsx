import { buildFieldAppInstallUrl } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { Button } from '@/components/ui/button'
import { useSignOut } from '@/lib/use-sign-out'

// The App PC access gate's blocking screen: shown (via router.tsx's
// `appLayoutRoute.beforeLoad`) to an authenticated User whose only Operation roles
// are ACTEUR, or who has no Operation at all. They belong on the field app; this
// closes the door clearly rather than dropping them into an empty PC.
// This is often the first Faufil screen an Acteur ever sees, so it reads
// from what they have (the field app) rather than what they're denied, and it
// shares AuthLayout with the other pre-auth screens instead of hand-rolling its
// own container (which is how it ended up with no logo and no language switcher).
export function NoCommandAccessPage() {
	const { t } = useTranslation()
	const handleSignOut = useSignOut()

	return (
		<AuthLayout title={t('commandAccess.title')}>
			<div className="flex flex-col gap-4">
				<p className="text-sm text-muted-foreground">{t('commandAccess.body')}</p>
				<Button asChild>
					<a href={buildFieldAppInstallUrl()}>{t('commandAccess.download')}</a>
				</Button>
				<p className="text-xs text-muted-foreground">{t('commandAccess.fallback')}</p>
				<Button
					type="button"
					variant="link"
					onClick={handleSignOut}
					className="h-auto self-start px-0 text-xs"
				>
					{t('commandAccess.signOut')}
				</Button>
			</div>
		</AuthLayout>
	)
}
