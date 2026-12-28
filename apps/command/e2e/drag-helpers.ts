import { type Locator, type Page, expect } from '@playwright/test'

// dnd-kit's PointerSensor needs the pointer to actually travel before it treats a
// mousedown as a drag, and it recomputes collisions on every move — a single jump
// from source to target lands with no intermediate `dragOver`, which is precisely
// the state that made drops miss. Moving in steps, and settling on the target for a beat
// before releasing, mirrors what a real mouse does.
export async function dragOnto(page: Page, source: Locator, target: Locator) {
	const from = await source.boundingBox()
	if (!from) throw new Error('drag source not measurable')

	// Grab the source at its own top-left-ish grip, not its centre: that is where
	// the drag handle lives, and it is the offset between grip and row that used to
	// push the elected drop zone downward.
	const startX = from.x + 12
	const startY = from.y + from.height / 2

	await page.mouse.move(startX, startY)
	await page.mouse.down()

	// Wait for dnd-kit to have actually picked the item up, rather than
	// assuming it did after a fixed pause. Its PointerSensor needs the pointer to
	// travel before it treats a mousedown as a drag; under full concurrency (7 workers
	// on this suite) the JS to process that move can be starved well past any timeout
	// we would have guessed, and the rest of the gesture then plays out against an
	// element nothing is dragging. That is the whole of this test's flakiness.
	await page.mouse.move(startX + 8, startY + 8)
	await expect(page.getByTestId('drag-overlay')).toBeVisible()

	// Measure the target only now that the drag has started. A User drag
	// inserts the temporary-Moyen drop zones above the target (« sans équipe »,
	// and the « ajouter à l'équipe » of every Team above it), which pushes it down by
	// tens of pixels; aiming at where it sat before the drag lands on one of those
	// zones instead. The overlay and the zones come from the same render, so once the
	// overlay is visible the layout the operator actually aims at is in place.
	const to = await target.boundingBox()
	if (!to) throw new Error('drag target not measurable')
	// Aim at the dead centre of the target, which is the whole point of the ticket.
	const endX = to.x + to.width / 2
	const endY = to.y + to.height / 2

	const steps = 10
	for (let i = 1; i <= steps; i++) {
		await page.mouse.move(
			startX + ((endX - startX) * i) / steps,
			startY + ((endY - startY) * i) / steps,
		)
	}

	// And wait for the aimed target to be the elected drop zone before releasing —
	// the state that matters. Releasing on a timer is what produced
	// "the User is absent from the Moyen we aimed at" with no other explanation.
	await expect(target).toHaveAttribute('data-drop-over', 'true')
	await page.mouse.up()
}
