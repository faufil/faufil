import { useDismissOnOutsideClick } from './use-dismiss-on-outside-click'
import { useEscapeToDismiss } from './use-escape-to-dismiss'
import type { useMapContextMenus } from './use-map-context-menus'
import type { PendingDrag } from './use-pending-drag'

type Drag = { pending: PendingDrag | null; cancel: () => void }

// How the map's transient states close: a click outside a context menu, or Escape
// for every menu, drag and drawing session at once.
export function useMapDismiss({
	contextMenus,
	assetDrag,
	poiDrag,
	drawModeActive,
	editingZoneId,
	setEditingZoneId,
	drawPerimeterActive,
	onDrawPerimeterModeChange,
}: {
	contextMenus: ReturnType<typeof useMapContextMenus>
	assetDrag: Drag
	poiDrag: Drag
	drawModeActive: boolean
	editingZoneId: string | null
	setEditingZoneId: (id: string | null) => void
	drawPerimeterActive: boolean
	onDrawPerimeterModeChange: (active: boolean) => void
}) {
	const { menus } = contextMenus
	// See useDismissOnOutsideClick's own comment for why this is a window-level
	// listener rather than each menu's own onClick.
	useDismissOnOutsideClick(menus.poi, contextMenus.closePoiMenu)
	useDismissOnOutsideClick(menus.asset, contextMenus.closeAssetMenu)
	useDismissOnOutsideClick(menus.group, contextMenus.closeGroupMenu)
	useDismissOnOutsideClick(menus.zone, contextMenus.closeZoneMenu)
	useDismissOnOutsideClick(menus.map, contextMenus.closeMapMenu)

	// A window-level listener, not this component's own onKeyDown — a right-click
	// doesn't reliably move keyboard focus into this subtree first, so an onKeyDown
	// here would miss Escape whenever focus is still elsewhere on the page.
	const somethingOpen = !!(
		menus.poi ||
		menus.asset ||
		menus.group ||
		menus.zone ||
		menus.map ||
		drawModeActive ||
		editingZoneId ||
		assetDrag.pending ||
		poiDrag.pending ||
		drawPerimeterActive
	)
	useEscapeToDismiss(somethingOpen, () => {
		contextMenus.closeAll()
		// Discards any dragged vertices, same as the Annuler button.
		setEditingZoneId(null)
		assetDrag.cancel()
		poiDrag.cancel()
		// Discards like Annuler, as the Zone vertex-edit line does
		// above; the draw-mode effect's own cleanup removes the in-progress
		// terra-draw feature once this flips false.
		onDrawPerimeterModeChange(false)
	})
}
