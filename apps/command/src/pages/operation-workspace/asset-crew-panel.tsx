import { useDraggable } from '@dnd-kit/core'
import {
	BatteryMedium,
	Clock,
	GripVertical,
	type LucideIcon,
	MoreHorizontal,
	Trash2,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PersonAvatar } from '@/components/person-avatar'
import { PresenceDot } from '@/components/presence-dot'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { LAST_SEEN_WARNING_MS, isLowBattery } from '@/lib/moyen-secondary-line'
import { getPresenceTier, presenceCompactLabel, presenceLabel } from '@/lib/presence'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

type AssignmentRow = RouterOutputs['assignment']['listActive'][number]

// The crew of an expanded Moyen card, out of asset-row-item.tsx.

// One compact metric = one glyph + one value, so the Moyen line-3 and
// the crew rows read as scannable icon+value pairs instead of a run of bare numbers
// ("14 h · 100 %" was ambiguous about which number meant what). Shared by both so
// the icon language and spacing can never drift between the two.
function InfoChip({
	icon: Icon,
	children,
	title,
	testId,
	className,
}: {
	icon: LucideIcon
	children: ReactNode
	title?: string
	testId?: string
	className?: string
}) {
	return (
		<span
			className={cn('flex items-center gap-0.5 whitespace-nowrap', className)}
			title={title}
			data-testid={testId}
		>
			<Icon className="size-3.5 shrink-0" aria-hidden />
			{children}
		</span>
	)
}

// The freshest position report of a User, as this panel needs it.
export interface UserPresence {
	capturedAt: Date
	// Nullable end to end: a report may carry no battery (the field app's
	// foreground-only provider has no battery API of its own).
	batteryLevel: number | null
}

interface UserRowProps {
	assignment: AssignmentRow
	presence: UserPresence | undefined
	editMode: boolean
	onUnassign: () => void
	// « Voir la fiche »; null leaves the row without a menu (public link, closed Operation).
	onOpenPerson: (() => void) | null
}

function UserRow({ assignment, presence, editMode, onUnassign, onOpenPerson }: UserRowProps) {
	const { t } = useTranslation()
	const lastCapturedAt = presence?.capturedAt
	const tier = getPresenceTier(lastCapturedAt)
	const lateReport =
		lastCapturedAt != null && Date.now() - lastCapturedAt.getTime() >= LAST_SEEN_WARNING_MS
	const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
		id: `user:${assignment.userId}:${assignment.assetId}`,
		data: { type: 'user' as const, userId: assignment.userId, fromAssetId: assignment.assetId },
		disabled: !editMode,
	})

	return (
		<div
			ref={setNodeRef}
			className={cn(
				// No own background: sits directly on the expanded panel's
				// own bg-warm-100 (AssetRowItem below), distinguished from other
				// rows by spacing/hover only, matching the mockup's per-user-row
				// style (which carries no background at all).
				'flex items-center gap-2 rounded-md px-1.5 py-[5px] hover:bg-warm-200 dark:hover:bg-white/5',
				isDragging && 'opacity-40',
			)}
		>
			{editMode && (
				<button
					type="button"
					{...attributes}
					{...listeners}
					aria-label={t('workspace.equipes.dragHandle')}
					className="flex shrink-0 cursor-grab items-center active:cursor-grabbing"
				>
					<GripVertical className="size-3.5 text-muted-foreground" />
				</button>
			)}
			{/* Silence is the default: no green dot when all is well,
			   an amber dot and time only once the last position is over 10 minutes old. */}
			{lateReport && <PresenceDot tier="stale" lastCapturedAt={lastCapturedAt} />}
			<PersonAvatar name={assignment.userName} image={assignment.userImage} />
			<span className="flex-1 truncate text-sm">{assignment.userName}</span>
			{/* Freshness and battery, right-aligned. Same compact chip and same
			   tooltip wording as the Moyen block, so the two never drift apart.
			   `shrink-0` and the drag handle staying first keep the edit-mode drag target
			   exactly where it was. */}
			<div className="flex shrink-0 items-center gap-2 text-muted-foreground text-xs">
				{lateReport && (
					<InfoChip
						icon={Clock}
						title={presenceLabel(t, tier, lastCapturedAt)}
						testId="crew-last-sent"
						className="text-amber-700 dark:text-warning"
					>
						{/* Plain text, no nested trigger: a Popover here used to sit
						under a row's action overlay and intercept its clicks. */}
						{presenceCompactLabel(t, tier, lastCapturedAt)}
					</InfoChip>
				)}
				{/* Unknown battery shows nothing at all — no placeholder, no "unknown" icon.
				   A missing reading is not a fact about the phone. Amber below 25 %. */}
				{presence?.batteryLevel != null && (
					<InfoChip
						icon={BatteryMedium}
						testId="crew-battery"
						className={
							isLowBattery(presence.batteryLevel) ? 'text-amber-700 dark:text-warning' : undefined
						}
					>
						{t('workspace.equipes.batteryPercent', { percent: Math.round(presence.batteryLevel) })}
					</InfoChip>
				)}
			</div>
			{editMode ? (
				// This unassigns the crew member from their Moyen (assignment.unassign),
				// it deletes nothing; the icon reads as destructive either way, but the old
				// aria-label borrowed `common.delete`'s "Supprimer", which told screen-reader
				// users the wrong action was about to happen.
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t('workspace.equipes.unassignFromMoyen')}
					onClick={onUnassign}
				>
					<Trash2 />
				</Button>
			) : (
				onOpenPerson && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							{/* Named for WHO it acts on. This button and the Moyen row's own
						    menu below both used the bare label "Actions", and a Moyen row
						    contains its crew rows: two different controls with one identical
						    accessible name inside the same subtree. Ambiguous for a screen
						    reader, and it made every e2e locator scoped to a Moyen row resolve
						    to several elements (debug-positions.spec.ts had already papered
						    over it with `.first()`). */}
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label={t('workspace.equipes.crewRowMenu', { name: assignment.userName })}
							>
								<MoreHorizontal />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem onSelect={onOpenPerson}>
								{t('workspace.assetSheet.open')}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				)
			)}
		</div>
	)
}

export function AssetCrewPanel({
	crew,
	presenceByUser,
	editMode,
	isTemporary,
	onUnassignUser,
	onOpenPerson,
}: {
	crew: AssignmentRow[]
	presenceByUser: Map<string, UserPresence>
	editMode: boolean
	isTemporary: boolean
	onUnassignUser: (userId: string) => void
	onOpenPerson: ((userId: string) => void) | null
}) {
	const { t } = useTranslation()
	// `userId` is nullable on the wire since account deletion
	// anonymizes assignment history. A crew list names people, so an
	// anonymized row has nobody to render; `listActive` only returns
	// live assignments, so this never filters anything out today.
	const namedCrew = crew.filter(
		(assignment): assignment is typeof assignment & { userId: string } =>
			assignment.userId !== null,
	)
	return (
		<div
			data-testid="asset-crew"
			className={cn(
				'flex flex-col gap-0.5 rounded-b-lg p-1',
				isTemporary ? 'bg-transparent' : 'bg-muted', // warm-100 in light, themed in dark
			)}
		>
			{crew.length === 0 && (
				<p className="px-1 py-1 text-xs text-muted-foreground">{t('workspace.equipes.noUsers')}</p>
			)}
			{namedCrew.map((assignment) => (
				<UserRow
					key={assignment.id}
					assignment={assignment}
					presence={presenceByUser.get(assignment.userId)}
					editMode={editMode}
					onUnassign={() => onUnassignUser(assignment.userId)}
					onOpenPerson={onOpenPerson && (() => onOpenPerson(assignment.userId))}
				/>
			))}
		</div>
	)
}
