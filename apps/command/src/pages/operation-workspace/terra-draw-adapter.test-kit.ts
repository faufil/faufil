import { TerraDrawExtend } from 'terra-draw'

// A stand-in for the MapLibre adapter: jsdom has no map to bind terra-draw to.
type Changes = Parameters<TerraDrawExtend.TerraDrawBaseAdapter['render']>[0]
type Styling = Parameters<TerraDrawExtend.TerraDrawBaseAdapter['render']>[1]

export class HeadlessAdapter extends TerraDrawExtend.TerraDrawBaseAdapter {
	private readonly element = document.createElement('div')
	constructor() {
		super({ coordinatePrecision: 9 })
	}
	getMapEventElement() {
		return this.element
	}
	clear() {}
	project(lng: number, lat: number) {
		return { x: lng, y: lat }
	}
	unproject(x: number, y: number) {
		return { lng: x, lat: y }
	}
	setCursor() {}
	getLngLatFromEvent(_event: PointerEvent | MouseEvent): { lng: number; lat: number } | null {
		return null
	}
	setDraggability() {}
	setDoubleClickToZoom() {}
	render(_changes: Changes, _styling: Styling) {}
}

type RenderedFeature = Changes['created'][number]

// Keeps what terra-draw last asked the map to draw, so a test can count the frames.
export class RecordingAdapter extends HeadlessAdapter {
	private readonly rendered = new Map<unknown, RenderedFeature>()
	get last(): RenderedFeature[] {
		return [...this.rendered.values()]
	}
	override render(changes: Changes) {
		for (const feature of [...changes.created, ...changes.updated]) {
			this.rendered.set(feature.id, feature)
		}
		for (const id of changes.deletedIds) this.rendered.delete(id)
	}
}
