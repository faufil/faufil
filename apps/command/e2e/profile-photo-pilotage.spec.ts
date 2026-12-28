import path from 'node:path'
import { type Locator, type Page, expect, test } from '@playwright/test'

import {
	assignCurrentUserToAsset,
	createAsset,
	createOrgAndEnter,
	goToProfile,
	loginAsNewUser,
} from './test-helpers'

// The profile photo next to the name: user menu, Pilotage, Participants. The captures
// are compared by hand with docs/design-refs/1998-photos-profil/renders/08-pilotage.png.
const AVATAR = path.join(__dirname, 'fixtures', 'avatar.png')
const USER = 'E2E Test User'
const CAPTURES = path.join(__dirname, '../../../docs/design-refs/1998-photos-profil/impl')

// The crew toggle has one name in both states: click until the panel is in the wanted state.
async function setCrewOpen(row: Locator, open: boolean) {
	await expect(async () => {
		if ((await row.getByTestId('asset-crew').count()) > 0 === open) return
		await row.getByRole('button', { name: 'Afficher les utilisateurs associés' }).click()
		await expect(row.getByTestId('asset-crew')).toHaveCount(open ? 1 : 0, { timeout: 1000 })
	}).toPass({ timeout: 10_000 })
}

// Away from the row and its focus, so Localiser and « … » do not cover the photos.
async function capturePanel(page: Page, name: string) {
	await page.mouse.move(900, 600)
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
	await page.waitForTimeout(300)
	return page.screenshot({
		path: `${CAPTURES}/${name}.png`,
		clip: { x: 0, y: 0, width: 640, height: 520 },
	})
}

test('a new profile photo shows in the menu at once, then on the Moyen and its crew', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await goToProfile(page)
	const menuButton = page.getByRole('button', { name: USER })
	await expect(menuButton.locator('img')).toHaveCount(0)

	const fileChooserPromise = page.waitForEvent('filechooser')
	await page.getByRole('button', { name: 'Changer la photo' }).click()
	await (await fileChooserPromise).setFiles(AVATAR)
	await expect(page.getByRole('button', { name: 'Retirer la photo' })).toBeVisible()
	// No reload: the session refetch after the upload reaches the menu.
	await expect(menuButton.locator('img')).toHaveAttribute('src', /\/api\/uploads\/files\//)

	await page.goto('/')
	await createOrgAndEnter(page, 'E2E Photo Org')
	const opName = `E2E Photo Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	const assetName = 'Binôme Laval'
	await createAsset(page, assetName, { status: 'Disponible' })

	await assignCurrentUserToAsset(page, assetName)
	const row = page.getByTestId('asset-row').filter({ hasText: assetName })
	await setCrewOpen(row, false)
	const stack = row.getByTestId('crew-avatars')
	await expect(stack).toHaveAttribute('aria-label', `Équipage : ${USER}`)
	await expect(stack.locator('img')).toHaveAttribute('src', /\/api\/uploads\/files\//)
	await expect(row.getByTestId('moyen-crew-count')).toHaveCount(0)
	// The card keeps its height: the photos are no taller than the chevron already on line 1.
	const chevron = row.getByRole('button', { name: 'Afficher les utilisateurs associés' })
	const stackHeight = (await stack.boundingBox())?.height ?? Number.POSITIVE_INFINITY
	expect(stackHeight).toBeLessThanOrEqual((await chevron.boundingBox())?.height ?? 0)
	await capturePanel(page, '2004-pilotage-clair')

	await setCrewOpen(row, true)
	const crew = row.getByTestId('asset-crew')
	await expect(crew.locator('img')).toHaveAttribute('src', /\/api\/uploads\/files\//)
	await capturePanel(page, '2004-pilotage-deplie-clair')

	// The workspace has no user menu: the `.dark` class is what the menu's toggle sets.
	await page.evaluate(() => document.documentElement.classList.add('dark'))
	await capturePanel(page, '2004-pilotage-deplie-sombre')
	await setCrewOpen(row, false)
	await capturePanel(page, '2004-pilotage-sombre')

	// Without a photo: the initials, in a circle of the same size.
	const workspace = page.url()
	await page.goto('/profile')
	await page.getByRole('button', { name: 'Retirer la photo' }).click()
	await expect(page.getByRole('button', { name: 'Retirer la photo' })).toHaveCount(0)
	await page.goto(workspace)
	await setCrewOpen(row, false)
	await expect(stack.locator('img')).toHaveCount(0)
	await expect(stack).toContainText('EU')
	await capturePanel(page, '2004-pilotage-initiales-clair')
})
