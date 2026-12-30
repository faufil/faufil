import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { DataTable, type DataTableColumn } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import type { TrackerGroup } from '@/lib/group-trackers'
import { type FreshnessRow, trackerKey } from '@/lib/tracker-freshness'

import { OrganizationLabel } from './organization-label'
import { TrackerMenu } from './tracker-columns'

const key = 'instanceAdmin.supervision'
// A group shows its first five Trackers until it is opened.
export const GROUP_PREVIEW_ROWS = 5
// The same column widths in every group, so the tables line up one under the other.
const COLUMN_WIDTH: Record<string, string> = {
	tracker: 'w-[32%]',
	asset: 'w-[22%]',
	tier: 'w-[18%]',
}

// One Operation of « Trackers en service » (mockup admin-08): its name to its fiche, the
// Organisation's logo and name, how many Trackers have no position, then its own table.
// Whether it is open is held by the page, keyed on the Operation, so a refresh keeps it. Not a
// named landmark: two Operations may share a name, and two landmarks may not.
export function TrackerGroupSection({
	group,
	columns,
	open,
	onOpen,
}: {
	group: TrackerGroup<FreshnessRow>
	columns: readonly DataTableColumn<FreshnessRow>[]
	open: boolean
	onOpen: () => void
}) {
	const { t } = useTranslation()
	const rows = open ? group.rows : group.rows.slice(0, GROUP_PREVIEW_ROWS)
	const hidden = group.rows.length - rows.length

	return (
		<section data-testid="tracker-group" className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
				<div className="flex min-w-0 items-center gap-3">
					<h3 className="truncate font-semibold">
						<Link
							to="/instance-admin/operations/$operationId"
							params={{ operationId: group.operationId }}
							className="text-foreground hover:underline"
						>
							{group.operationName}
						</Link>
					</h3>
					<OrganizationLabel organization={group.organization} />
				</div>
				<p className="text-sm text-muted-foreground">
					{group.silent > 0 && (
						<>
							<span className="font-medium text-destructive">
								{t(`${key}.group.silent`, { count: group.silent })}
							</span>
							{', '}
						</>
					)}
					{t(`${key}.group.total`, { count: group.rows.length })}
				</p>
			</div>
			<DataTable
				columns={columns.map((column) => ({ ...column, className: COLUMN_WIDTH[column.key] }))}
				rows={rows}
				rowKey={trackerKey}
				actions={(row) => <TrackerMenu row={row} />}
				actionsLabel={t('instanceAdmin.table.actions')}
			/>
			{hidden > 0 && (
				<Button variant="ghost" size="sm" className="self-start" onClick={onOpen}>
					{t(`${key}.group.showOthers`, { count: hidden })}
				</Button>
			)}
		</section>
	)
}
