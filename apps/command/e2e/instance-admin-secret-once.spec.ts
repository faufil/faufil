import { type Locator, type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// Headless Chromium hides scrollbars; Chrome on Windows (or macOS set to always show them)
// gives them room, which made the key field taller once the key was shown.
test.use({ locale: 'fr-FR', launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const visibleScrollbars =
	'::-webkit-scrollbar{height:12px} ::-webkit-scrollbar-thumb{background:#888}'

// Showing the whole key in « Brancher » widened the dialog from 672 to 730 px and
// pushed « Copier », « Copier la commande » and « Terminer » out of it.
async function horizontalBox(locator: Locator) {
	const box = await locator.boundingBox()
	if (!box) throw new Error('not rendered')
	return { left: box.x, right: box.x + box.width }
}

async function expectInside(dialog: Locator, buttons: Locator[]) {
	const frame = await horizontalBox(dialog)
	for (const button of buttons) {
		const box = await horizontalBox(button)
		expect(box.left).toBeGreaterThanOrEqual(frame.left - 0.5)
		expect(box.right).toBeLessThanOrEqual(frame.right + 0.5)
	}
	const overflow = await dialog.evaluate((node) => {
		const frame = node.getBoundingClientRect()
		const out = [...node.querySelectorAll('*')]
			.filter((child) => child.getBoundingClientRect().right > frame.right + 0.5)
			.map((child) => `${child.tagName}.${child.className}`.slice(0, 160))
		return { width: window.innerWidth, extra: node.scrollWidth - node.clientWidth, out }
	})
	expect(overflow).toEqual({ width: overflow.width, extra: 0, out: [] })
}

type Box = { x: number; y: number; width: number; height: number } | null

// boundingBox() reports fractional pixels while the dialog settles: half a pixel of slack,
// so a real shift (the 6 px one of an earlier revision) still fails.
function expectSameSpot(actual: Box[], expected: Box[]) {
	expect(actual).toHaveLength(expected.length)
	actual.forEach((box, i) => {
		const before = expected[i]
		if (!box || !before) throw new Error('not rendered')
		expect(Math.abs(box.x - before.x)).toBeLessThanOrEqual(0.5)
		expect(Math.abs(box.y - before.y)).toBeLessThanOrEqual(0.5)
	})
}

async function openConnectDialog(page: Page, orgName: string) {
	await page.goto('/instance-admin/access/agents')
	const name = `Agent large ${Date.now()}`
	await page.getByRole('button', { name: 'Créer un agent' }).first().click()
	const create = page.getByRole('dialog')
	await create.getByLabel('Nom').fill(name)
	await create.getByLabel(orgName).check()
	await create.getByRole('button', { name: 'Créer et brancher' }).click()
	const connect = page.getByRole('dialog', { name: `Brancher « ${name} »` })
	await expect(connect.getByText('Clé montrée une seule fois')).toBeVisible()
	return connect
}

// Shows then hides the key at three widths; the dialog and its buttons never overflow.
async function expectKeyInsideAtAllWidths(page: Page, dialog: Locator, others: Locator[]) {
	const key = dialog.getByRole('note')
	const copy = key.getByRole('button', { name: 'Copier', exact: true })
	const buttons = [copy, ...others]
	await page.addStyleTag({ content: visibleScrollbars })
	const boxes = () => Promise.all(buttons.map((button) => button.boundingBox()))

	for (const width of [1440, 1024, 390]) {
		await page.setViewportSize({ width, height: 900 })
		// The dialog zooms in when it opens: measure once it has settled.
		await dialog.evaluate((node) => Promise.allSettled(node.getAnimations().map((a) => a.finished)))
		await expectInside(dialog, buttons)
		const masked = await boxes()
		const field = await key.locator('code').boundingBox()

		await key.getByRole('button', { name: 'Afficher' }).click()
		await expect(key.getByRole('button', { name: 'Masquer' })).toBeVisible()
		await expectInside(dialog, buttons)
		expectSameSpot(await boxes(), masked)
		const shown = await key.locator('code').boundingBox()
		if (!shown || !field) throw new Error('not rendered')
		expect(Math.abs(shown.height - field.height)).toBeLessThanOrEqual(0.5)

		await key.getByRole('button', { name: 'Masquer' }).click()
		await expect(key.getByRole('button', { name: 'Afficher' })).toBeVisible()
	}
}

test('« Brancher » : la clé affichée reste dans la fenêtre', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const { orgName } = await createOrgAndEnter(page, 'Secours du Diois')
	const connect = await openConnectDialog(page, orgName)

	await expectKeyInsideAtAllWidths(page, connect, [
		connect.getByRole('button', { name: 'Copier la commande' }),
		connect.getByRole('button', { name: 'Terminer' }),
	])
})

// The API key sits in a plain column, not straight in the dialog's grid: SecretOnce must
// hold its width whatever wraps it.
test('« Créer une clé » : la clé affichée reste dans la fenêtre', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await page.goto('/instance-admin/access/api-keys')
	await page.getByRole('button', { name: 'Créer une clé' }).first().click()
	const create = page.getByRole('dialog')
	await create.getByLabel('Nom de la clé').fill(`Clé large ${Date.now()}`)
	await create.getByRole('button', { name: 'Créer', exact: true }).click()
	const created = page.getByRole('dialog', { name: 'Clé créée' })
	await expect(created.getByText('Clé montrée une seule fois')).toBeVisible()

	await expectKeyInsideAtAllWidths(page, created, [
		created.getByRole('button', { name: 'Terminer' }),
	])
})
