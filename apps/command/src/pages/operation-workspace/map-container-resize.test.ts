import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { watchMapContainerResize } from './map-container-resize'

// maplibre-gl's own `trackResize` ResizeObserver (see maplibre-gl-dev.js's
// `_setupResizeObserver`) discards the very first entry it receives, assuming
// the Map constructor already read the container's correct size
// synchronously — this fake lets a test drive that same "first entry, then
// later entries" shape without a real browser ResizeObserver (unavailable
// under vitest's default node environment).
class FakeResizeObserver {
	static instances: Array<FakeResizeObserver> = []
	disconnected = false
	observed: Array<Element> = []

	constructor(private callback: ResizeObserverCallback) {
		FakeResizeObserver.instances.push(this)
	}

	observe(target: Element) {
		this.observed.push(target)
	}

	unobserve() {}

	disconnect() {
		this.disconnected = true
	}

	trigger() {
		this.callback([] as unknown as Array<ResizeObserverEntry>, this as unknown as ResizeObserver)
	}
}

beforeEach(() => {
	FakeResizeObserver.instances = []
	vi.stubGlobal('ResizeObserver', FakeResizeObserver)
})

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('watchMapContainerResize', () => {
	it("calls back on the very first observed entry, unlike maplibre-gl's own tracker", () => {
		const onResize = vi.fn()
		watchMapContainerResize({} as Element, onResize)
		FakeResizeObserver.instances[0]?.trigger()
		expect(onResize).toHaveBeenCalledTimes(1)
	})

	it('calls back again on every later entry', () => {
		const onResize = vi.fn()
		watchMapContainerResize({} as Element, onResize)
		const observer = FakeResizeObserver.instances[0]
		observer?.trigger()
		observer?.trigger()
		expect(onResize).toHaveBeenCalledTimes(2)
	})

	it('observes the given container', () => {
		const container = {} as Element
		watchMapContainerResize(container, vi.fn())
		expect(FakeResizeObserver.instances[0]?.observed).toEqual([container])
	})

	it('disconnects the observer once the returned cleanup runs', () => {
		const stop = watchMapContainerResize({} as Element, vi.fn())
		stop()
		expect(FakeResizeObserver.instances[0]?.disconnected).toBe(true)
	})
})
