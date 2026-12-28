import { Building2, Radio, Users } from 'lucide-react'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { PresenceDot } from '@/components/presence-dot'
import type { PresenceTier } from '@/lib/presence'
import { cn } from '@/lib/utils'

import { useAssetLook } from './asset-look'
import type { ThreadNature } from './messages-thread-helpers'

const NATURE_ICON: Record<Exclude<ThreadNature, 'asset'>, typeof Radio> = {
	broadcast: Radio,
	organization: Building2,
	team: Users,
}

// A Moyen is its Type icon on its status colour, as on its Pilotage card, never
// initials; Diffusion/Organisation/Équipe get a pictogram. Shared by the list and the header.
// `presenceTier`: the list's Fraîcheur badge; the header says presence in words.
export function ThreadAvatar({
	nature,
	assetId,
	presenceTier,
	lastCapturedAt,
}: {
	nature: ThreadNature
	assetId?: string | null
	presenceTier?: PresenceTier | null
	lastCapturedAt?: Date | string | null
}) {
	const look = useAssetLook(nature === 'asset' ? assetId : null)
	const Icon = nature === 'asset' ? (look?.Icon ?? ICON_COMPONENTS.Truck) : NATURE_ICON[nature]
	const color = look?.color
	return (
		<span className="relative inline-flex shrink-0">
			<span
				data-testid={nature === 'asset' ? 'asset-avatar' : undefined}
				className={cn(
					'flex size-8 items-center justify-center rounded-full',
					!color && 'bg-muted text-muted-foreground',
				)}
				style={color ? { backgroundColor: `${color}26`, color } : undefined}
			>
				<Icon aria-hidden className="size-4" />
			</span>
			{presenceTier && (
				<PresenceDot
					tier={presenceTier}
					lastCapturedAt={lastCapturedAt}
					className="absolute -right-0.5 -bottom-0.5 ring-2 ring-background"
				/>
			)}
		</span>
	)
}
