// maplibre-gl's own `trackResize` ResizeObserver (maplibre-gl.js's
// `_setupResizeObserver`) deliberately discards the *first* entry it
// receives, on the assumption that the `Map` constructor already read the
// container's correct size synchronously a moment earlier. That assumption
// doesn't hold in this page's layout: `OperationMap` mounts inside a
// `flex-1` panel (`OperationMapLayout`) whose own box can still be settling
// on the very tick the map is constructed, so the constructor can capture a
// stale size — and since the swallowed entry is never replayed, the map
// stays wrong (blank canvas, no source caches) until some later, unrelated
// resize (a window resize, a sidebar toggle) finally gets a *second*,
// non-swallowed entry through. Watching the same container with an
// independent observer that acts on every entry — including the first —
// corrects the map to its real box the moment the browser reports one, with
// no dependency on a synthetic `resize` event.
export function watchMapContainerResize(container: Element, onResize: () => void): () => void {
	const observer = new ResizeObserver(() => {
		onResize()
	})
	observer.observe(container)
	return () => observer.disconnect()
}
