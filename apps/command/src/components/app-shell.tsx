import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { CircleHelp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { FaufilLogo } from '@/components/faufil-logo'
import { FeedbackButton } from '@/components/feedback-button'
import { HeaderBreadcrumb } from '@/components/header-breadcrumb'
import { LanguageSwitcher } from '@/components/language-switcher'
import { PhoneAppHeader } from '@/components/phone-app-header'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { UserMenu } from '@/components/user-menu'
import { withWhatsNew } from '@/components/whats-new/whats-new-shell-provider'
import { authClient } from '@/lib/auth-client'
import { COMMAND_APP_DOCS_URL } from '@/lib/docs-links'
import { useDocumentTitleWriter } from '@/lib/document-title'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'

export const AppShell = withWhatsNew(AppShellLayout)
function AppShellLayout() {
	const { t } = useTranslation()
	const { data: session } = authClient.useSession()
	// Cheap boolean — the "Administration d'instance" entry only shows for Instance
	// Managers. The route and every data procedure enforce it too; this just
	// keeps the nav uncluttered for everyone else.
	const trpc = useTRPC()
	const { data: instanceManager } = useQuery(trpc.instanceAdmin.amInstanceManager.queryOptions())
	useDocumentTitleWriter(t('shell.title'))
	// On a phone the Operation draws its own header; elsewhere the logo and the
	// account menu, which then also carries the language, the help and the feedback.
	const compact = useCompactLayout()
	const inOperation = useLocation({ select: (l) => l.pathname.startsWith('/operations/') })

	return (
		// A fixed height, not `min-h-screen`: a floor lets the page grow past the viewport
		// (the Journal only accumulates) and leaves no bounded height for the `flex-1 min-h-0`
		// chains below. `dvh` on a phone follows the browser's address bar.
		<div
			className={`flex ${compact ? 'h-dvh' : 'h-screen'} flex-col bg-background text-foreground`}
		>
			{/* `-top-full`, not `-translate-y-full` from `top-2`: translate alone left an 8px sliver
			of the pill visible above the header. */}
			<a
				href="#main-content"
				className="-top-full fixed left-2 z-50 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-all focus-visible:top-2"
			>
				{t('nav.skipToContent')}
			</a>
			{compact ? (
				!inOperation && <PhoneAppHeader />
			) : (
				<header className="flex h-14 shrink-0 items-center gap-4 border-b bg-card px-5">
					<Link to="/" className="shrink-0">
						<FaufilLogo />
					</Link>
					<HeaderBreadcrumb />
					<div className="ml-auto flex items-center gap-2">
						<FeedbackButton />
						{/* docs.faufil.org on every page: a link, not a HelpHint. */}
						<Tooltip>
							<TooltipTrigger asChild>
								<a
									href={COMMAND_APP_DOCS_URL}
									target="_blank"
									rel="noreferrer"
									aria-label={t('nav.help')}
									className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
								>
									<CircleHelp className="size-4" aria-hidden="true" />
								</a>
							</TooltipTrigger>
							<TooltipContent>{t('nav.help')}</TooltipContent>
						</Tooltip>
						<LanguageSwitcher />
						{session?.user && (
							<UserMenu
								user={session.user}
								isInstanceManager={instanceManager?.isInstanceManager ?? false}
							/>
						)}
					</div>
				</header>
			)}
			{/* No width/padding here: pages opt into `mx-auto w-full max-w-6xl p-4`, the workspace
			takes the full viewport. `flex flex-col` so a page fills the height with `flex-1 min-h-0`
			(a block parent's height isn't "definite" for a child's percentage height). */}
			<main id="main-content" className="flex min-h-0 flex-1 flex-col">
				<Outlet />
			</main>
		</div>
	)
}
