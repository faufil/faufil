import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The icon picker inside the Asset Type dialog: grouped by theme, search by
// synonym, keyboard choice, and the picker fits the screen.
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/1772-icon-picker/impl')

test.use({ locale: 'fr-FR' })

test('Icon picker: themes, search, keyboard, captures', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)

	const orgName = `E2E Icons Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	const organizationId = new URL(page.url()).pathname.split('/')[2]

	await page.goto(`/organizations/${organizationId}/models/asset-types`)
	await page.getByRole('button', { name: 'Créer un type' }).click()
	const dialog = page.getByRole('dialog')
	await dialog.getByLabel('Nom').fill('Bateau de secours')

	// Open: the search field has the focus, the icons are grouped under themes.
	await dialog.getByRole('button', { name: 'Camion' }).click()
	const search = page.getByRole('textbox', { name: 'Rechercher une icône' })
	await expect(search).toBeFocused()
	await expect(page.getByRole('heading', { name: 'Secours' })).toBeVisible()
	// The chosen icon, under Véhicules far down the list, is scrolled into view.
	const chosen = page.getByRole('button', { name: 'Camion', pressed: true })
	await expect(chosen).toBeInViewport()

	// The picker stays inside the viewport.
	const box = await page.locator('[data-slot="popover-content"]').boundingBox()
	if (!box) throw new Error('picker not laid out')
	expect(box.y).toBeGreaterThanOrEqual(0)
	expect(box.y + box.height).toBeLessThanOrEqual(900)

	await chosen.hover()
	await expect(page.getByRole('tooltip', { name: 'Camion' })).toBeVisible()
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'icones-par-theme.png') })

	// Search by synonym, without accents, then choose with the keyboard.
	await search.focus()
	await search.fill('zodiac')
	await expect(page.getByRole('button', { name: 'Bateau pneumatique' })).toBeVisible()
	await expect(page.getByRole('heading', { name: 'Secours' })).toHaveCount(0)
	await page.mouse.move(0, 0)
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'recherche-zodiac.png') })

	await search.press('ArrowDown')
	await expect(page.getByRole('button', { name: 'Bateau pneumatique' })).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(search).toHaveCount(0)
	await expect(dialog.getByRole('button', { name: 'Bateau pneumatique' })).toBeVisible()

	// Escape closes the picker, not the dialog.
	await dialog.getByRole('button', { name: 'Bateau pneumatique' }).click()
	await search.fill('xyzzy')
	await expect(page.getByText('Aucune icône pour « xyzzy »')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(search).toHaveCount(0)
	await expect(dialog).toBeVisible()
})
