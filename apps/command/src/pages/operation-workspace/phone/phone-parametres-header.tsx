import { Link } from '@tanstack/react-router'
import { ChevronLeft, UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PageTitle } from '@/components/page-title'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { ParametresLink } from '../parametres-link'
import { canSetUp } from '../parametres-pending'
import type { ParametresSection } from '../parametres-sections'
import { FromTemplatesButton, type TypeCatalog } from '../parametres-types-banner'
import { TypesCreateButton } from '../parametres-types-sections'
import { ParticipantsAddPeople } from '../participants-add-people'
import { useOperationWorkspace } from '../workspace-context'

const BACK =
	'flex size-11 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring'
const TYPE_SECTIONS = ['types-moyens', 'types-poi', 'types-zones'] as const

function BackLink({ section }: { section: ParametresSection }) {
	const { t } = useTranslation()
	const { operationId } = useOperationWorkspace()
	const icon = <ChevronLeft className="size-6" aria-hidden="true" />
	// The list goes back to « Plus », where it was opened; a section goes back to the list.
	if (section === 'vue-ensemble') {
		return (
			<Link
				to="/operations/$operationId/plus"
				params={{ operationId }}
				search={(prev) => prev}
				aria-label={t('workspace.phone.tabs.plus')}
				className={BACK}
			>
				{icon}
			</Link>
		)
	}
	return (
		<ParametresLink
			operationId={operationId}
			section="vue-ensemble"
			aria-label={t('workspace.tabs.parametres')}
			className={BACK}
		>
			{icon}
		</ParametresLink>
	)
}

// The three Type catalogs share one line of the list: these chips switch between them.
export function TypeSwitch({ section }: { section: ParametresSection }) {
	const { t } = useTranslation()
	const { operationId } = useOperationWorkspace()
	return (
		<nav aria-label={t('workspace.parametres.navGroups.types')} className="flex gap-2">
			{TYPE_SECTIONS.map((entry) => (
				<ParametresLink
					key={entry}
					operationId={operationId}
					section={entry}
					aria-current={entry === section ? 'page' : undefined}
					className={cn(
						'flex min-h-10 items-center rounded-full border px-3.5 text-sm',
						entry === section
							? 'border-primary bg-primary/12 font-medium text-primary'
							: 'text-foreground',
					)}
				>
					{t(`workspace.parametres.types.switch.${entry}`)}
				</ParametresLink>
			))}
		</nav>
	)
}

export function InviteButton({ className }: { className?: string }) {
	const { t } = useTranslation()
	const { operationId } = useOperationWorkspace()
	return (
		<Button asChild className={className}>
			<ParametresLink operationId={operationId} section="participants">
				<UserPlus />
				{t('workspace.parametres.overview.invite')}
			</ParametresLink>
		</Button>
	)
}

// The page's actions. Always the last slot of `ParametresHeader`, in both layouts: the
// dialogs they open keep their state when the width crosses 768 px.
export function HeaderActions({
	section,
	catalog,
	phone,
}: {
	section: ParametresSection
	catalog: TypeCatalog | undefined
	phone: boolean
}) {
	if (section === 'participants') return <ParticipantsAddPeople />
	if (!catalog) return null
	return (
		<div className={cn('flex items-center gap-2', phone ? 'flex-wrap' : 'shrink-0')}>
			<FromTemplatesButton catalog={catalog} />
			<TypesCreateButton section={section} />
		</div>
	)
}

// Paramètres on a phone: back, the title, and « Inviter » on the list. The
// description and the page's actions come under it, from `ParametresHeader`.
export function PhoneParametresTopBar({ section }: { section: ParametresSection }) {
	const { t } = useTranslation()
	const ws = useOperationWorkspace()
	const isList = section === 'vue-ensemble'
	const title = isList
		? t('workspace.tabs.parametres')
		: t(`workspace.parametres.sections.${section}.title`)

	return (
		<div className="sticky top-0 z-10 -mx-4 flex min-h-15 shrink-0 items-center gap-1 border-b bg-background px-2">
			<BackLink section={section} />
			<PageTitle title={title} className="min-w-0 flex-1 truncate text-xl" />
			{isList && canSetUp(ws) && <InviteButton className="mr-2" />}
		</div>
	)
}
