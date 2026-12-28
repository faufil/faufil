// Split out of parametres-membres-section.tsx
// (the file-size ratchet, scripts/check-file-size.mjs) rather than grown further: this block is
// self-contained (only reads the props below), so it earns its own module
// the same way join-link-dialogs.tsx already got its own file for the block
// beside it. Deliberately its own section, not folded into Join Links: two
// entry points into an Operation, two screens, so an Admin revoking one
// never forgets the other.
import { useTranslation } from 'react-i18next'

import { EntityList } from '@/components/entity-list'
import { SectionHeader } from '@/components/section-header'
import { Badge } from '@/components/ui/badge'

import { ActivePublicLinkRow, PublicLinkCreateGate, type PublicLinkRow } from './dialogs'

export function PublicLinksSection({
	operationId,
	operationIsTraining,
	isOperationAdmin,
	publicLinks,
}: {
	operationId: string
	operationIsTraining: boolean
	isOperationAdmin: boolean
	publicLinks: PublicLinkRow[] | undefined
}) {
	const { t } = useTranslation()
	const hasLinks = (publicLinks?.length ?? 0) > 0
	if (!hasLinks && !(isOperationAdmin && operationIsTraining)) return null

	return (
		<>
			<SectionHeader
				title={
					// "Liens de démonstration" while creating one stays limited to Training Operations.
					<span className="flex items-center gap-2">
						{t('operationPublicLinks.title')}
						<Badge variant="warning">{t('operationPublicLinks.trainingBadge')}</Badge>
					</span>
				}
				level="section"
				actions={
					<PublicLinkCreateGate
						operationId={operationId}
						isOperationAdmin={isOperationAdmin}
						operationIsTraining={operationIsTraining}
					/>
				}
			/>
			{publicLinks && hasLinks && (
				<EntityList
					items={publicLinks}
					isLoading={false}
					loadingText=""
					emptyText=""
					renderItem={(link) => <ActivePublicLinkRow link={link} />}
				/>
			)}
		</>
	)
}
