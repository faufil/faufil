import { useQuery } from '@tanstack/react-query'
import { Link, Navigate } from '@tanstack/react-router'
import {
	ChevronRight,
	CircleHelp,
	File,
	History,
	Languages,
	Layers,
	MessageSquareText,
	Route,
	Settings,
	UserRound,
} from 'lucide-react'
import { type ComponentType, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FeedbackDialog } from '@/components/feedback-button'
import { LANGUAGES } from '@/components/language-switcher'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { authClient } from '@/lib/auth-client'
import { chooseLanguage } from '@/lib/choose-language'
import { COMMAND_APP_DOCS_URL } from '@/lib/docs-links'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { useOperationWorkspace } from '../workspace-context'

const ROW =
	'flex min-h-14 w-full items-center gap-4 border-b px-4 py-2 text-left text-base outline-none hover:bg-muted focus-visible:bg-muted'

function RowBody({
	icon: Icon,
	label,
	detail,
}: { icon: ComponentType<{ className?: string }>; label: string; detail?: string }) {
	return (
		<>
			<Icon className="size-6 shrink-0" aria-hidden="true" />
			<span className="flex min-w-0 flex-1 flex-col">
				<span>{label}</span>
				{detail && <span className="text-muted-foreground text-sm">{detail}</span>}
			</span>
			<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
		</>
	)
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
	return (
		<section>
			{title && (
				<h2 className="px-4 pt-6 pb-2 font-medium text-muted-foreground text-sm">{title}</h2>
			)}
			<ul>{children}</ul>
		</section>
	)
}

function OperationRows({ operationId }: { operationId: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	// The Rejeu only for an « expérimental » account, as in the rail.
	const { data: experimental } = useQuery(trpc.instanceAdmin.amExperimental.queryOptions())
	const link = (to: string, icon: ComponentType<{ className?: string }>, label: string) => (
		<li key={to}>
			<Link
				to={`/operations/$operationId/${to}` as '/operations/$operationId/routing'}
				params={{ operationId }}
				search={(prev) => prev}
				className={ROW}
			>
				<RowBody icon={icon} label={label} />
			</Link>
		</li>
	)
	return (
		<Section>
			{link('routing', Route, t('workspace.tabs.routing'))}
			{link('calques', Layers, t('workspace.tabs.calques'))}
			{link('files', File, t('workspace.tabs.files'))}
			{experimental?.experimental && link('timeTravel', History, t('workspace.tabs.timeTravel'))}
			{link('parametres', Settings, t('workspace.tabs.parametres'))}
		</Section>
	)
}

function AccountRows() {
	const { t, i18n } = useTranslation()
	const { data: session } = authClient.useSession()
	const [feedbackOpen, setFeedbackOpen] = useState(false)
	const language = LANGUAGES.find((l) => l.code === i18n.language)?.label
	return (
		<Section title={session?.user.name || session?.user.email}>
			<li>
				<Link to="/profile" className={ROW}>
					<RowBody icon={UserRound} label={t('workspace.phone.profile')} />
				</Link>
			</li>
			<li>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button type="button" className={ROW}>
							<RowBody icon={Languages} label={t('nav.language')} detail={language} />
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						{LANGUAGES.map((l) => (
							<DropdownMenuItem
								key={l.code}
								data-active={i18n.language === l.code}
								onSelect={() => chooseLanguage(i18n, l.code)}
							>
								{l.label}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
			</li>
			<li>
				<a href={COMMAND_APP_DOCS_URL} target="_blank" rel="noreferrer" className={ROW}>
					<RowBody icon={CircleHelp} label={t('nav.help')} />
				</a>
			</li>
			<li>
				<button type="button" className={ROW} onClick={() => setFeedbackOpen(true)}>
					<RowBody icon={MessageSquareText} label={t('feedback.trigger')} />
				</button>
				<FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
			</li>
		</Section>
	)
}

// « Plus », the phone's fifth tab: the workspace tabs the bar has no room
// for, then the account. From 768 px up its address leads back to Pilotage.
export function OperationPlusTab() {
	const { t } = useTranslation()
	const compact = useCompactLayout()
	const { operationId } = useOperationWorkspace()
	if (!compact) {
		return (
			<Navigate
				to="/operations/$operationId/equipes"
				params={{ operationId }}
				search={(prev) => prev}
				replace
			/>
		)
	}
	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
			<h2 className="border-b px-4 py-4 font-heading font-semibold text-xl">
				{t('workspace.phone.tabs.plus')}
			</h2>
			<OperationRows operationId={operationId} />
			<AccountRows />
		</div>
	)
}
