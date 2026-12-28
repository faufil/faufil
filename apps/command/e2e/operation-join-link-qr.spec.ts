import { expect, test } from '@playwright/test'

import { openAddPeople } from './add-people-helpers'
import { createOperationAndGoToMembers, createOrgAndEnter, loginAsNewUser } from './test-helpers'

// « QR code ou lien » of « Ajouter des personnes » shows the Join Link of
// the chosen role, then the active QR code is listed in « Invitations et QR codes ».
test('QR code ou lien shows the QR code of the chosen role and lists it as active', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E QR Org')
	await createOperationAndGoToMembers(page, 'E2E QR Op')

	const window = await openAddPeople(page)
	await window.getByRole('button', { name: 'QR code ou lien' }).click()
	await window.getByLabel('Rôle', { exact: true }).selectOption('ACTEUR')
	await expect(window.getByRole('img', { name: 'QR code du lien de jointure' })).toBeVisible()
	await expect(window.getByText("Valable jusqu'à la clôture")).toBeVisible()

	// Escape closes the full-screen view, not the window behind it.
	await window.getByRole('button', { name: 'Plein écran' }).click()
	const fullscreen = page.getByTestId('join-link-fullscreen')
	await expect(fullscreen).toBeVisible()
	await expect(fullscreen.getByText('E2E QR Op')).toBeVisible()
	await expect(fullscreen.getByText(/Rôle : Acteur/)).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(fullscreen).toBeHidden()
	await expect(window.getByRole('img', { name: 'QR code du lien de jointure' })).toBeVisible()

	await window.getByRole('button', { name: 'Fermer' }).click()
	await page.getByRole('tab', { name: /Invitations et QR codes/ }).click()
	await expect(page.getByText('QR codes actifs')).toBeVisible()
	await expect(page.getByRole('button', { name: 'Révoquer' }).first()).toBeVisible()
})
