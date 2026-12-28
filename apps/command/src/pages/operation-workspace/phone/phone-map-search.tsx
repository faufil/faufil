import { ChevronLeft, Search } from 'lucide-react'
import { type ComponentProps, useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { MapSearchBar } from '../map-search-bar'
import { useOptionalOperationWorkspace } from '../workspace-context'

// On a phone the map search opens over the whole screen from the header's
// magnifier: Moyens, POI and places, as on the desktop. Choosing a result closes it and frames
// the map on it. The header and the map are far apart in the tree: they share this small store.
// The button only shows while a map can be searched (not in the Rejeu). The search sits in
// <body>: the map's box is its own stacking layer, under the sheet and the tab bar.

type State = { mounted: number; open: boolean }
let state: State = { mounted: 0, open: false }
const listeners = new Set<() => void>()

function update(next: Partial<State>) {
	state = { ...state, ...next }
	for (const listener of listeners) listener()
}
function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}
const read = () => state

export function usePhoneSearchState() {
	return useSyncExternalStore(subscribe, read, read)
}

export function setPhoneSearchOpen(open: boolean) {
	update({ open })
}

/** The header's buttons: back to the Operations, the magnifier. */
export const HEADER_BUTTON_CLASS =
	'flex size-11 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** The header's magnifier. */
export function PhoneSearchButton() {
	const { t } = useTranslation()
	const { mounted } = usePhoneSearchState()
	if (mounted === 0) return null
	return (
		<button
			type="button"
			aria-label={t('workspace.mapSearch.open')}
			className={HEADER_BUTTON_CLASS}
			onClick={() => setPhoneSearchOpen(true)}
		>
			<Search className="size-6" aria-hidden="true" />
		</button>
	)
}

type SearchProps = ComponentProps<typeof MapSearchBar>

/** Mounted with the map: the search over the whole screen, once the magnifier is touched. */
export function PhoneMapSearch(props: SearchProps) {
	const { t } = useTranslation()
	const { open } = usePhoneSearchState()
	const rootRef = useRef<HTMLDivElement>(null)
	const revealMap = useOptionalOperationWorkspace()?.phoneSheet.revealMap

	useEffect(() => {
		update({ mounted: state.mounted + 1 })
		return () => update({ mounted: state.mounted - 1, open: false })
	}, [])
	useEffect(() => {
		if (open) rootRef.current?.querySelector('input')?.focus()
	}, [open])

	if (!open) return null
	const close = () => setPhoneSearchOpen(false)
	const closing =
		<A extends unknown[]>(action: (...args: A) => void) =>
		(...args: A) => {
			close()
			action(...args)
		}

	return createPortal(
		<div
			ref={rootRef}
			data-testid="phone-map-search"
			className="fixed inset-0 z-50 flex flex-col bg-background pt-[env(safe-area-inset-top)] [&_[role=listbox]]:max-h-none [&_[role=listbox]]:shadow-none [&_[role=listbox]]:ring-0"
			onKeyDown={(event) => {
				// The bar's own Escape clears the query first; an empty one closes the search.
				if (event.key === 'Escape' && !(event.target as HTMLInputElement).value) close()
			}}
		>
			<div className="flex min-h-0 flex-1 items-start gap-1 py-2 pr-3 pl-1">
				<button
					type="button"
					aria-label={t('common.close')}
					className={HEADER_BUTTON_CLASS}
					onClick={close}
				>
					<ChevronLeft className="size-6" aria-hidden="true" />
				</button>
				<div className="max-h-full min-w-0 flex-1 overflow-y-auto pt-1">
					<MapSearchBar
						{...props}
						onFlyTo={closing((lat: number, lon: number) => {
							revealMap?.()
							props.onFlyTo(lat, lon)
						})}
						onAddPlaceAsPoi={closing(props.onAddPlaceAsPoi)}
					/>
				</div>
			</div>
		</div>,
		document.body,
	)
}
