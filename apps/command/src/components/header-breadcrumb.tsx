import { useQuery } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { useTRPC } from '@/lib/trpc'

// "Organisations › name" sits in the app header on the Organization
// pages (design-refs/1602, org-01 and org-07). Operation pages keep their own.
export function HeaderBreadcrumb() {
	const pathname = useRouterState({ select: (state) => state.location.pathname })
	const match = /^\/organizations(?:\/([^/]+))?/.exec(pathname)
	// `/` is the Organizations list too, for anyone not sent straight to their own.
	if (pathname === '/') return <Crumbs />
	if (!match) return null
	return <Crumbs organizationId={match[1]} />
}

function Crumbs({ organizationId }: { organizationId?: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: organization } = useQuery({
		...trpc.organization.get.queryOptions({ id: organizationId ?? '' }),
		enabled: !!organizationId,
	})

	return (
		<Breadcrumb>
			<BreadcrumbList>
				<BreadcrumbItem>
					{organizationId ? (
						<BreadcrumbLink to="/organizations">{t('organizations.title')}</BreadcrumbLink>
					) : (
						<BreadcrumbPage>{t('organizations.title')}</BreadcrumbPage>
					)}
				</BreadcrumbItem>
				{organization && (
					<>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>{organization.name}</BreadcrumbPage>
						</BreadcrumbItem>
					</>
				)}
			</BreadcrumbList>
		</Breadcrumb>
	)
}
