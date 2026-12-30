import type { TFunction } from 'i18next'
import { MapPinPlus, Search, X } from 'lucide-react'
import { type KeyboardEvent, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type MessageLocation, decimalCoordinates, formatDistanceMeters } from '@faufil/domain'

import { cn } from '@/lib/utils'

import { locationIcon } from './message-location-card'
import { type PlaceOption, placeOptions, selectableOptions } from './message-place-options'
import { formatMessageTime } from './messages-panel-helpers'
import { type ComposerPlace, usePlaceSources } from './use-composer-place'

// The list of « Joindre un lieu »: one search, the POIs then the
// Moyens, or the coordinates it reads. ↑ ↓ walk the joinable rows, Entrée joins, Échap closes.

function rowTitle(location: MessageLocation): string {
	const { lat, lon } = location
	if (location.kind !== 'point' || lat === null || lon === null) return location.name ?? ''
	return decimalCoordinates(lat, lon)
}

function rowDetail(option: PlaceOption, t: TFunction, language: string): string {
	const { location, distanceMeters, unavailable } = option
	if (unavailable === 'paused') return t('workspace.messages.location.paused')
	if (unavailable) return t('workspace.messages.place.noPosition')
	if (location.kind === 'asset' && location.positionAt) {
		const time = formatMessageTime(location.positionAt, language)
		return t('workspace.messages.location.seenAt', { time })
	}
	if (distanceMeters === null) return ''
	return t('workspace.messages.place.distance', {
		distance: formatDistanceMeters(distanceMeters, language),
	})
}

function PlaceRow({
	option,
	detail,
	active,
	id,
	onChoose,
}: {
	option: PlaceOption
	detail: string
	active: boolean
	id: string
	onChoose: () => void
}) {
	const { Icon, className } = locationIcon(option.location)
	const disabled = !!option.unavailable
	return (
		<div
			id={id}
			// biome-ignore lint/a11y/useSemanticElements: an ARIA listbox option with rich content is not a native <option>.
			role="option"
			tabIndex={-1}
			aria-selected={active}
			aria-disabled={disabled}
			onMouseDown={(event) => event.preventDefault()}
			onClick={disabled ? undefined : onChoose}
			onKeyDown={(event) => event.key === 'Enter' && !disabled && onChoose()}
			className={cn(
				'flex items-center gap-2.5 rounded-lg px-2.5 py-2',
				disabled ? 'text-muted-foreground' : 'cursor-pointer hover:bg-muted',
				active && 'bg-primary/15 hover:bg-primary/15',
			)}
		>
			<Icon className={cn('size-5 shrink-0', disabled ? 'opacity-60' : className)} aria-hidden />
			<span className="min-w-0 flex-1 truncate font-medium">{rowTitle(option.location)}</span>
			{detail && <span className="shrink-0 text-muted-foreground text-xs">{detail}</span>}
		</div>
	)
}

function SectionTitle({ children }: { children: string }) {
	return (
		<div className="px-2.5 pt-2 pb-1 font-medium text-muted-foreground text-xs">{children}</div>
	)
}

export function MessagePlacePicker({
	place,
	onChoose,
	onPickOnMap,
}: {
	place: ComposerPlace
	onChoose: (location: MessageLocation) => void
	onPickOnMap?: () => void
}) {
	const { t, i18n } = useTranslation()
	const listId = useId()
	const [query, setQuery] = useState('')
	const [activeIndex, setActiveIndex] = useState(0)
	const sources = usePlaceSources(place)
	const { origin } = place
	const options = useMemo(
		() => placeOptions({ query, ...sources, origin, locale: i18n.language }),
		[query, sources, origin, i18n.language],
	)
	const selectable = selectableOptions(options)
	const active = selectable[Math.min(activeIndex, selectable.length - 1)]
	const optionId = (option: PlaceOption) => `${listId}-${option.key}`

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
		if (step && selectable.length > 0) {
			event.preventDefault()
			const current = active ? selectable.indexOf(active) : 0
			setActiveIndex((current + step + selectable.length) % selectable.length)
		} else if (event.key === 'Enter' && active) {
			event.preventDefault()
			onChoose(active.location)
		}
	}

	const row = (option: PlaceOption, detail: string) => (
		<PlaceRow
			key={option.key}
			id={optionId(option)}
			option={option}
			detail={detail}
			active={option === active}
			onChoose={() => onChoose(option.location)}
		/>
	)
	const formats = 'workspace.equipes.byCoordinates.formats'
	const empty = options.kind === 'list' && options.pois.length === 0 && options.assets.length === 0

	return (
		<div className="flex flex-col gap-1">
			<div className="flex items-center gap-2 rounded-lg border px-2.5 focus-within:border-primary">
				<Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
				<input
					// biome-ignore lint/a11y/noAutofocus: the popover opens to type in it
					autoFocus
					role="combobox"
					aria-expanded
					aria-controls={listId}
					aria-activedescendant={active ? optionId(active) : undefined}
					aria-label={t('workspace.messages.place.search')}
					placeholder={t('workspace.messages.place.search')}
					value={query}
					onChange={(event) => {
						setQuery(event.target.value)
						setActiveIndex(0)
					}}
					onKeyDown={handleKeyDown}
					className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
				/>
				{query && (
					<button
						type="button"
						aria-label={t('workspace.messages.place.clear')}
						onClick={() => setQuery('')}
						className="rounded p-0.5 text-muted-foreground hover:text-foreground"
					>
						<X className="size-4" aria-hidden />
					</button>
				)}
			</div>
			<div
				id={listId}
				// biome-ignore lint/a11y/useSemanticElements: an ARIA combobox listbox popup (rich options) is not a native <select>.
				role="listbox"
				tabIndex={-1}
				className="max-h-72 overflow-y-auto text-sm"
			>
				{options.kind === 'coordinates' ? (
					<>
						<SectionTitle>{t('workspace.messages.place.coordinates')}</SectionTitle>
						{options.readings.map(({ format, option }) => row(option, t(`${formats}.${format}`)))}
					</>
				) : (
					<>
						{options.pois.length > 0 && (
							<SectionTitle>{t('workspace.messages.place.pois')}</SectionTitle>
						)}
						{options.pois.map((option) => row(option, rowDetail(option, t, i18n.language)))}
						{options.assets.length > 0 && (
							<SectionTitle>{t('workspace.messages.place.assets')}</SectionTitle>
						)}
						{options.assets.map((option) => row(option, rowDetail(option, t, i18n.language)))}
					</>
				)}
				{empty && (
					<div className="px-2.5 py-2 text-muted-foreground">
						{t('workspace.messages.place.none')}
					</div>
				)}
			</div>
			{onPickOnMap && (
				<button
					type="button"
					onClick={onPickOnMap}
					className="flex items-center gap-2.5 border-t px-2.5 pt-2.5 pb-1 font-medium text-primary text-sm hover:underline focus-visible:underline focus-visible:outline-none"
				>
					<MapPinPlus className="size-5" aria-hidden />
					{t('workspace.messages.place.pickOnMap')}
				</button>
			)}
		</div>
	)
}
