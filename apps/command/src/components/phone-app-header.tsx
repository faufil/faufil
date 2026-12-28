import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CircleHelp, Languages, MessageSquareText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FaufilLogo } from '@/components/faufil-logo'
import { FeedbackDialog } from '@/components/feedback-button'
import { LANGUAGES } from '@/components/language-switcher'
import {
	DropdownMenuItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import { UserMenu } from '@/components/user-menu'
import { authClient } from '@/lib/auth-client'
import { chooseLanguage } from '@/lib/choose-language'
import { COMMAND_APP_DOCS_URL } from '@/lib/docs-links'
import { useTRPC } from '@/lib/trpc'

// The app header on a phone, outside an Operation: the logo and the account
// menu. The language, the help and the feedback move into that menu.
export function PhoneAppHeader() {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const { data: session } = authClient.useSession()
	const { data: instanceManager } = useQuery(trpc.instanceAdmin.amInstanceManager.queryOptions())
	// Outside the menu: the menu unmounts its items when it closes.
	const [feedbackOpen, setFeedbackOpen] = useState(false)

	const extraItems = (
		<>
			<DropdownMenuSeparator />
			<DropdownMenuSub>
				<DropdownMenuSubTrigger>
					<Languages />
					{t('nav.language')}
				</DropdownMenuSubTrigger>
				<DropdownMenuSubContent>
					<DropdownMenuRadioGroup
						value={i18n.language}
						onValueChange={(code) => chooseLanguage(i18n, code)}
					>
						{LANGUAGES.map((l) => (
							<DropdownMenuRadioItem key={l.code} value={l.code}>
								{l.label}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuSubContent>
			</DropdownMenuSub>
			<DropdownMenuItem asChild>
				<a href={COMMAND_APP_DOCS_URL} target="_blank" rel="noreferrer">
					<CircleHelp />
					{t('nav.help')}
				</a>
			</DropdownMenuItem>
			<DropdownMenuItem onSelect={() => setFeedbackOpen(true)}>
				<MessageSquareText />
				{t('feedback.trigger')}
			</DropdownMenuItem>
		</>
	)

	return (
		<header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-4">
			<Link to="/" className="shrink-0">
				<FaufilLogo />
			</Link>
			{session?.user && (
				<UserMenu
					user={session.user}
					isInstanceManager={instanceManager?.isInstanceManager ?? false}
					extraItems={extraItems}
				/>
			)}
			<FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
		</header>
	)
}
