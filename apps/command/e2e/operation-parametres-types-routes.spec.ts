import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The Type pages of the Operation settings: what a Zone Type does to routes, the
// POI panel that keeps what was typed, and the Zone Types page captured next to
// 05-types-de-zones.png in light, dark and English.
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')

async function createOperation(page: Page) {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Types Org')
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Types Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	return new URL(page.url()).pathname.split('/')[2]
}

function row(page: Page, name: string) {
	return page.locator('.divide-y > div').filter({ hasText: name })
}

async function editZoneType(page: Page, name: string, menu: { actions: string; edit: string }) {
	await row(page, name).getByRole('button', { name: menu.actions }).click()
	await page.getByRole('menuitem', { name: menu.edit }).click()
	return page.getByRole('dialog')
}

test('Zone Types say what they do to routes, and are captured', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 940 })
	const operationId = await createOperation(page)
	await page.goto(`/operations/${operationId}/parametres/types-zones`)

	await expect(page.getByText('Copiés des modèles de l’Organisation à la création.')).toBeVisible()
	await expect(page.getByRole('button', { name: 'Reprendre un modèle' })).toBeVisible()
	await expect(row(page, 'Interdite').getByText('Contournée')).toBeVisible()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '05-types-de-zones-liste.png'),
		animations: 'disabled',
	})

	const fr = { actions: 'Actions', edit: 'Modifier' }
	let dialog = await editZoneType(page, 'Interdite', fr)
	await expect(dialog.getByRole('heading', { name: 'Modifier « Interdite »' })).toBeVisible()
	await expect(dialog.getByRole('radio', { name: /^Contourner/ })).toBeChecked()
	await dialog.getByRole('radio', { name: /^Aucun effet/ }).check()
	await expect(dialog.getByText('Les zones déjà dessinées gardent leur effet.')).toBeVisible()
	await dialog.getByRole('radio', { name: /^Contourner/ }).check()
	await expect(dialog.getByText('Les zones déjà dessinées gardent leur effet.')).toBeHidden()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '05-types-de-zones.png'),
		animations: 'disabled',
	})

	await page.evaluate(() => window.localStorage.setItem('faufil-theme', 'dark'))
	await page.reload()
	dialog = await editZoneType(page, 'Interdite', fr)
	await expect(dialog.getByRole('radio', { name: /^Contourner/ })).toBeChecked()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '05-types-de-zones-dark.png'),
		animations: 'disabled',
	})

	await page.evaluate(() => {
		window.localStorage.setItem('faufil-theme', 'light')
		window.localStorage.setItem('faufil-language', 'en')
	})
	await page.reload()
	await expect(row(page, 'Interdite').getByText('Avoided')).toBeVisible()
	dialog = await editZoneType(page, 'Interdite', { actions: 'Actions', edit: 'Edit' })
	await expect(dialog.getByRole('radio', { name: /^Avoid/ })).toBeChecked()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '05-types-de-zones-en.png'),
		animations: 'disabled',
	})
})

test('the POI Type panel keeps what was typed until the loss is confirmed', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 940 })
	const operationId = await createOperation(page)
	await page.goto(`/operations/${operationId}/parametres/types-poi`)
	const rows = page.locator('.divide-y > div')
	await rows.nth(0).click()
	const name = page.getByLabel('Nom', { exact: true })
	await name.fill('Point renommé')

	await rows.nth(1).click()
	const confirm = page.getByRole('alertdialog')
	await expect(confirm.getByText('Fermer sans enregistrer ?')).toBeVisible()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'types-de-poi-confirmation.png'),
		animations: 'disabled',
	})
	await confirm.getByRole('button', { name: 'Continuer la saisie' }).click()
	await expect(name).toHaveValue('Point renommé')

	await page.getByText('Général', { exact: true }).click()
	await expect(confirm.getByText('Fermer sans enregistrer ?')).toBeVisible()
	await confirm.getByRole('button', { name: 'Continuer la saisie' }).click()
	await expect(page).toHaveURL(/\/parametres\/types-poi$/)

	await page.getByRole('heading', { name: 'Types de POI' }).click()
	await page.keyboard.press('Escape')
	await confirm.getByRole('button', { name: 'Fermer sans enregistrer' }).click()
	await expect(name).toBeHidden()
})
