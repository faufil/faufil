import AxeBuilder from '@axe-core/playwright'
import { type Locator, type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, inviteOrganizationMember, loginAsNewUser } from './test-helpers'

// One screen of each group (Mes opérations, Mon compte, an Organisation page, the
// Paramètres of an Operation) without an axe error at WCAG 2.2 A and AA, in light and dark,
// with one h1 and the page named in the browser tab. Then the whole way from the login page
// to a new check-in delay, with the keyboard only.
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']
const OPERATION = 'Veille du massif'

async function createOperation(page: Page): Promise<string> {
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(OPERATION)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: OPERATION, exact: true }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

async function expectAccessible(page: Page, heading: string, title: string | RegExp) {
	await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
	await expect(page.locator('h1')).toHaveCount(1)
	await expect(page).toHaveTitle(title)
	// The WCAG tags skip axe's empty header cell and h1 rules (best practices) and its rule for a
	// name that contains the visible text (experimental): run them too.
	const wcag = await new AxeBuilder({ page }).withTags(WCAG).analyze()
	const headings = await new AxeBuilder({ page })
		.withRules(['empty-table-header', 'page-has-heading-one', 'label-content-name-mismatch'])
		.analyze()
	expect(
		[...wcag.violations, ...headings.violations].map(
			(violation) =>
				`${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
		),
	).toEqual([])
}

for (const theme of ['light', 'dark'] as const) {
	test(`Paramètres, Organisation, Mes opérations et Mon compte sans erreur axe, thème ${theme}`, async ({
		page,
	}) => {
		test.setTimeout(120_000)
		await page.setViewportSize({ width: 1440, height: 900 })
		await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [
			'faufil-theme',
			theme,
		] as const)
		await loginAsNewUser(page)
		await expect(page).toHaveURL('/')
		const { orgName, organizationId } = await createOrgAndEnter(page, 'E2E A11y Org')
		const operationId = await createOperation(page)

		await page.goto(`/organizations/${organizationId}/people`)
		await inviteOrganizationMember(page, `e2e-${crypto.randomUUID()}@example.test`, 'MEMBER')
		await expectAccessible(page, 'Personnes', `Personnes · ${orgName}`)
		await page.getByRole('tab', { name: /^Personnes/ }).click()
		await expect(page.getByRole('button', { name: 'Actions pour E2E Test User' })).toBeVisible()
		await expectAccessible(page, 'Personnes', `Personnes · ${orgName}`)

		await page.goto(`/operations/${operationId}/parametres/securite`)
		await expectAccessible(page, 'SOS et solo', `SOS et solo · ${OPERATION}`)
		await page.goto(`/operations/${operationId}/parametres/participants`)
		await expectAccessible(page, 'Participants', `Participants · ${OPERATION}`)

		await page.goto('/my-operations')
		await expect(page.getByRole('link', { name: OPERATION })).toBeVisible()
		await expectAccessible(page, 'Mes opérations', 'Mes opérations')

		await page.goto('/profile')
		await expectAccessible(page, 'Mon compte', 'Mon compte')
	})
}

// Tab until `target` has the focus: the keyboard reaches it, in the page's own order.
async function tabTo(page: Page, target: Locator, max = 80) {
	for (let i = 0; i < max; i++) {
		if (await target.evaluate((element) => element === document.activeElement)) return
		await page.keyboard.press('Tab')
	}
	throw new Error(`not reached with Tab: ${target}`)
}

test('de la connexion à un nouveau délai de check-in, au clavier seulement', async ({ page }) => {
	test.setTimeout(120_000)
	await page.setViewportSize({ width: 1440, height: 900 })
	const { email, password } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await createOrgAndEnter(page, 'E2E Clavier Org')
	await createOperation(page)
	await page.context().clearCookies()

	await page.goto('/login')
	await tabTo(page, page.getByLabel('Email'))
	await page.keyboard.type(email)
	await tabTo(page, page.getByRole('textbox', { name: 'Mot de passe' }))
	await page.keyboard.type(password)
	await page.keyboard.press('Enter')

	// A member of one Organisation lands on its Operations.
	await expect(page).toHaveURL(/\/organizations\/[^/]+\/operations$/)
	await tabTo(page, page.getByRole('link', { name: OPERATION, exact: true }))
	await page.keyboard.press('Enter')
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)

	await tabTo(page, page.getByRole('link', { name: /^Paramètres$/ }))
	await page.keyboard.press('Enter')
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await tabTo(page, settingsNav.getByRole('link', { name: 'SOS et solo' }))
	await page.keyboard.press('Enter')
	await expect(page.getByRole('heading', { level: 1, name: 'SOS et solo' })).toBeVisible()

	await tabTo(page, page.getByRole('button', { name: 'Ajouter' }))
	await page.keyboard.press('Enter')
	await page.keyboard.press('Tab')
	await page.keyboard.press('Enter')
	await expect(page.getByRole('button', { name: /^Retirer / })).toBeVisible()

	const solo = page.getByRole('switch', { name: 'Sortie en solo' })
	await tabTo(page, solo)
	await page.keyboard.press('Space')
	await expect(solo).toBeChecked()

	const checkIn = page.getByLabel('Check-in toutes les')
	await tabTo(page, checkIn)
	await page.keyboard.press('ControlOrMeta+A')
	await page.keyboard.type('45')
	await page.keyboard.press('Enter')
	await expect(page.getByText('Enregistré').last()).toBeVisible()
	await expect(page.getByText('toutes les 45 min')).toBeVisible()
})
