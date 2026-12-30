import { buildBasemapOptions, isThirdPartyBasemap } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { basemapThumbnail } from '@/lib/basemap-thumbnails'
import { HAS_INSTANCE_STYLE } from '@/lib/default-map-style'
import { persistMapStyleId } from '@/lib/map-preferences'
import { cn } from '@/lib/utils'

import { SectionTitle } from './map-display-parts'
import type { MapSettingsProps } from './map-settings-props'
import { useTouchTargets } from './touch-targets'

const P = 'workspace.map.display'

// The IGN basemaps drop « (France) » here: the picture says where they are.
const BASEMAP_OPTIONS = buildBasemapOptions('workspace.map').map((option) =>
	option.id === 'ign-plan' || option.id === 'ign-ortho'
		? { ...option, labelKey: option.labelKey.replace('workspace.map.', `${P}.`) }
		: option,
)

export function BasemapSection({ mapStyleId, setMapStyleId }: MapSettingsProps) {
	const { t } = useTranslation()
	const touch = useTouchTargets()
	return (
		<section className="flex flex-col gap-2">
			<SectionTitle>{t(`${P}.basemap`)}</SectionTitle>
			{/* biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset */}
			<div role="group" aria-label={t(`${P}.basemap`)} className="grid grid-cols-4 gap-2">
				{BASEMAP_OPTIONS.map((option) => {
					const selected = mapStyleId === option.id
					return (
						<button
							key={option.id}
							type="button"
							aria-pressed={selected}
							data-testid={`map-display-basemap-${option.id}`}
							onClick={() => {
								setMapStyleId(option.id)
								persistMapStyleId(window.localStorage, option.id)
							}}
							className="group flex min-w-0 flex-col items-center gap-1 rounded-lg outline-none"
						>
							<span className="relative block w-full">
								<img
									src={basemapThumbnail(option.id)}
									alt=""
									className={cn(
										'block w-full rounded-lg object-cover group-focus-visible:ring-offset-2',
										touch ? 'h-[58px]' : 'h-[46px]',
										selected
											? 'ring-2 ring-primary ring-offset-2 ring-offset-popover'
											: 'ring-1 ring-border group-hover:ring-foreground/30 group-focus-visible:ring-2 group-focus-visible:ring-ring',
									)}
								/>
								{isThirdPartyBasemap(option.id, HAS_INSTANCE_STYLE) && (
									<span className="absolute bottom-1 left-1 rounded bg-black/65 px-1 text-[10px] leading-4 text-white">
										{t('workspace.map.basemapOnline')}
									</span>
								)}
							</span>
							<span
								className={cn(
									'whitespace-nowrap',
									touch ? 'text-sm' : 'text-xs',
									selected ? 'font-bold text-primary' : 'text-foreground',
								)}
							>
								{t(option.labelKey)}
							</span>
						</button>
					)
				})}
			</div>
		</section>
	)
}
