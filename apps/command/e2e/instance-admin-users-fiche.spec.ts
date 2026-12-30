import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

test.use({ locale: 'fr-FR' })
// The shared dev database holds many users from past runs: the lists get a long first wait.
test.setTimeout(300_000)
const SLOW_LIST = { timeout: 120_000 }

// Utilisateurs with the Organisations of each person, and a person's fiche with the
// Organisation owning each Operation. The captures are compared by hand with
// docs/design-refs/2832-administration-instance-v2/renders/02-utilisateurs,
// 03-fiche-utilisateur and 19-utilisateurs-sombre, in light, dark and English.
// `loginAsNewUser` provisions its e2e user as an Instance Manager.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/2832-administration-instance-v2/impl',
)

async function seed(page: Page, name: string) {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page, name)
	await expect(page).toHaveURL('/')
}

async function createOperation(page: Page, name: string) {
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(name)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
}

async function openUsers(page: Page, suffix: string) {
	await page.goto('/instance-admin/users')
	await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
	await page.getByRole('searchbox').fill(suffix)
	await expect(page.getByRole('row')).toHaveCount(2, SLOW_LIST)
}

test('Administration d’instance : Organisations au survol et Opérations sur la fiche', async ({
	page,
}) => {
	const suffix = crypto.randomUUID().slice(0, 8)
	const name = `Nina Sabatier ${suffix}`
	await seed(page, name)
	const orgs = []
	for (const prefix of ['Brigade des Cimes', 'Cordée Sud', 'Secours du Val']) {
		await page.goto('/organizations')
		orgs.push(await createOrgAndEnter(page, `${prefix} ${suffix}`))
	}
	const operationName = `Crue de novembre ${suffix}`
	await createOperation(page, operationName)

	// From three Organisations, their number; the list opens on keyboard focus and closes
	// with Escape.
	await openUsers(page, suffix)
	const trigger = page.getByRole('button', { name: '3 Organisations' })
	await trigger.focus()
	const tooltip = page.getByRole('tooltip')
	for (const org of orgs) await expect(tooltip).toContainText(org.orgName)
	// A screenshot alone: the open tooltip sits in a portal outside the landmarks, which axe's
	// `region` rule reports for any tooltip. The page itself is checked in the captures below.
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '02-utilisateurs-survol-clair.png'),
		animations: 'disabled',
	})
	await page.keyboard.press('Escape')
	await expect(tooltip).toBeHidden()

	// The fiche: each Organisation, and the Organisation owning the Operation.
	await page.getByRole('link', { name, exact: true }).click()
	await expect(page.getByRole('heading', { name })).toBeVisible()
	const operationRow = page.getByRole('row').filter({ hasText: operationName })
	await expect(operationRow).toContainText(orgs[2]?.orgName ?? '')
	await expect(operationRow).toContainText('Admin')
	for (const org of orgs) {
		await expect(page.getByRole('link', { name: org.orgName }).first()).toBeVisible()
	}
})

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr' },
	{ name: 'sombre', theme: 'dark', language: 'fr' },
	{ name: 'en', theme: 'light', language: 'en' },
] as const

for (const mode of MODES) {
	test(`Administration d’instance : Utilisateurs et fiche, captures et axe, ${mode.name}`, async ({
		page,
	}) => {
		const suffix = crypto.randomUUID().slice(0, 8)
		const name = `Dana Lefèvre ${suffix}`
		await seed(page, name)
		await createOrgAndEnter(page, `Secours du Val ${suffix}`)
		await createOperation(page, `Trail des Deux Rives ${suffix}`)
		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
			},
			[mode.theme, mode.language] as const,
		)

		await openUsers(page, suffix)
		await capture(page, `02-utilisateurs-${mode.name}`)

		await page.getByRole('link', { name, exact: true }).click()
		await expect(page.getByRole('heading', { name })).toBeVisible()
		await expect(page.getByRole('table').nth(1)).toBeVisible()
		await capture(page, `03-fiche-utilisateur-${mode.name}`)
	})
}

async function capture(page: Page, name: string) {
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, `${name}.png`), animations: 'disabled' })
	// The Organisation and Opération selects can list the whole shared database: axe would
	// spend minutes on their options. The selects themselves are labelled.
	const results = await new AxeBuilder({ page }).exclude('select').analyze()
	expect(
		results.violations.map(
			(violation) =>
				`${name} ${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
		),
	).toEqual([])
}
