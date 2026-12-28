import { useTranslation } from 'react-i18next'

import { PageTitle } from '@/components/page-title'

import { canSetUp } from './parametres-pending'
import type { ParametresSection } from './parametres-sections'
import { type TypeCatalog, TypesSubtitle } from './parametres-types-banner'
import { HeaderActions, InviteButton, TypeSwitch } from './phone/phone-parametres-header'
import { useOperationWorkspace } from './workspace-context'

// The settings sections that are a Type catalog, and which one: their header carries
// where the catalog came from and "Reprendre un modèle".
export const TYPE_SECTION_CATALOG = {
	'types-moyens': 'asset',
	'types-poi': 'poi',
	'types-zones': 'zone',
} as const satisfies Partial<Record<ParametresSection, TypeCatalog>>

const BOX = {
	desktop: 'flex max-w-5xl items-end justify-between gap-4',
	phone: 'flex flex-col gap-3',
}

// Title and description of the section in view, with its page actions.
// One component for both layouts, the actions always in its last slot, so crossing 768 px
// keeps an open dialog and what is typed in it. On a phone the title is in the top bar.
export function ParametresHeader({
	section,
	phone,
}: { section: ParametresSection; phone: boolean }) {
	const { t } = useTranslation()
	const ws = useOperationWorkspace()
	const isList = section === 'vue-ensemble'
	const catalog = TYPE_SECTION_CATALOG[section as keyof typeof TYPE_SECTION_CATALOG]
	const subtitle = (
		<p className="text-sm text-muted-foreground">
			{catalog ? (
				<TypesSubtitle catalog={catalog} />
			) : (
				t(`workspace.parametres.sections.${section}.description`)
			)}
		</p>
	)

	return (
		<div className={phone ? `${BOX.phone}${isList ? ' hidden' : ''}` : BOX.desktop}>
			{phone && catalog && <TypeSwitch section={section} />}
			{!phone && (
				<div>
					<PageTitle title={t(`workspace.parametres.sections.${section}.title`)} />
					{subtitle}
				</div>
			)}
			{phone && subtitle}
			{!phone && isList && canSetUp(ws) && <InviteButton />}
			<HeaderActions section={section} catalog={catalog} phone={phone} />
		</div>
	)
}
