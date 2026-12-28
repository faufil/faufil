import path from 'node:path'
import { expect, test } from '@playwright/test'

import { goToProfile, loginAsNewUser } from './test-helpers'

const AVATAR_FIXTURE = path.join(__dirname, 'fixtures/avatar.png')

test('uploads and displays a profile avatar', async ({ page }) => {
	await loginAsNewUser(page)
	await goToProfile(page)
	await expect(page.getByRole('heading', { name: 'Profil' })).toBeVisible()

	const fileChooserPromise = page.waitForEvent('filechooser')
	await page.getByRole('button', { name: 'Changer la photo' }).click()
	const fileChooser = await fileChooserPromise
	await fileChooser.setFiles(AVATAR_FIXTURE)

	// The current photo shows in the « Profil » card.
	const avatarImg = page.locator('#profil img')
	await expect(avatarImg).toHaveAttribute('src', /\/api\/uploads\/files\/[0-9a-f-]+\.webp$/)

	const src = await avatarImg.getAttribute('src')
	if (!src) throw new Error('avatar image has no src')
	const imgResponse = await page.request.get(src)
	expect(imgResponse.status()).toBe(200)
	expect(imgResponse.headers()['content-type']).toBe('image/webp')

	await page.getByRole('button', { name: 'Retirer la photo' }).click()
	await expect(page.locator('#profil img')).toHaveCount(0)
	await expect(page.getByRole('button', { name: 'Retirer la photo' })).toHaveCount(0)
})

test('uploads and displays an organization logo', async ({ page }) => {
	await loginAsNewUser(page)

	const orgName = `E2E Upload Org ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une organisation' }).first().click()
	await page.getByLabel('Nom').fill(orgName)
	await page.getByLabel('Sigle').fill(`E2E-${crypto.randomUUID().slice(0, 8)}`)
	const fileChooserPromise = page.waitForEvent('filechooser')
	await page.getByRole('dialog').getByRole('button', { name: 'Choisir une image' }).click()
	const fileChooser = await fileChooserPromise
	await fileChooser.setFiles(AVATAR_FIXTURE)

	await expect(page.getByRole('dialog').locator('img[alt=""]')).toHaveAttribute(
		'src',
		/\/api\/uploads\/files\/[0-9a-f-]+\.webp$/,
	)

	await page.getByRole('dialog').getByRole('button', { name: 'Continuer' }).click()
	await page.getByRole('dialog').getByRole('button', { name: "Créer l'Organisation" }).click()
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await expect(orgCard.locator('img[alt=""]')).toBeVisible()
})
