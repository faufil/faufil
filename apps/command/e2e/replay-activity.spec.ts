import { expect, test } from '@playwright/test'

import { openReplay, setUpReplayOperation } from './replay-helpers'
import { reportPosition } from './test-helpers'

// The Rejeu tab opens its session at live, with a history frozen at that
// instant. A Moyen moving afterwards must still show in the activity strip: at live,
// the history follows the live edge through delta loads.
test('at live, the activity strip counts a move reported after the tab opened', async ({
	page,
}) => {
	const { operationId } = await setUpReplayOperation(page)
	await openReplay(page, operationId)
	const strip = page.getByTestId('replay-activity-strip')
	await expect(strip.locator('[title*="en mouvement"]')).toHaveCount(0)

	// About a kilometre north of the setup's only fix: well past the 25 m threshold.
	await reportPosition(page, operationId, { lat: 48.8656, lon: 2.3522, accuracy: 10 })

	await expect(strip.locator('[title*="1 Moyen en mouvement"]').first()).toBeVisible({
		timeout: 15_000,
	})
})

// The slider's transparent input sits over the track: it must not cover the
// bottom of the strip, or the shortest bars (an empty slice is 2 px) never get their
// tooltip.
test('every activity bar, even an empty one, is reachable by the pointer', async ({ page }) => {
	const { operationId } = await setUpReplayOperation(page)
	await openReplay(page, operationId)
	const bar = page
		.getByTestId('replay-activity-strip')
		.locator('[title*="aucun mouvement"]')
		.first()
	await expect(bar).toBeVisible()
	const box = await bar.boundingBox()
	if (!box) throw new Error('the activity bar has no bounding box')

	const hit = await bar.evaluate(
		(element, point) => document.elementFromPoint(point.x, point.y) === element,
		{ x: box.x + box.width / 2, y: box.y + box.height / 2 },
	)
	expect(hit).toBe(true)
})
