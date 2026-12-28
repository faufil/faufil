import { type Locator, type Page, expect, test } from '@playwright/test'

import { createAsset, createOrgAndEnter, loginAsNewUser } from './test-helpers'

// « Affecter » without drag and drop, from a Moyen and from an unassigned
// member. The drag stays covered by equipes-drag-drop.spec.ts.

const USER = 'E2E Test User'
const CAPTURES = '../../docs/design-refs/1539-coordination-moyens/impl'

// The rail and the Pilotage panel, compared to planche 6 (`6-mode-modifier.png`).
function capturePanel(page: Page, name: string) {
	return page.screenshot({
		path: `${CAPTURES}/${name}.png`,
		clip: { x: 0, y: 0, width: 565, height: 720 },
	})
}

async function setUpTwoMoyens(page: Page) {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Assign Org')

	const opName = `E2E Assign Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Assign Team ${crypto.randomUUID()}`
	const nameA = `Moyen A ${crypto.randomUUID().slice(0, 8)}`
	const nameB = `Moyen B ${crypto.randomUUID().slice(0, 8)}`

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()
	await createAsset(page, nameA, { team: teamName })
	await createAsset(page, nameB, { team: teamName })

	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()

	return {
		teamName,
		nameA,
		nameB,
		rowA: page.getByTestId('asset-row').filter({ hasText: nameA }),
		rowB: page.getByTestId('asset-row').filter({ hasText: nameB }),
	}
}

async function expectCrewMember(row: Locator, present: boolean) {
	await expect(async () => {
		if ((await row.getByTestId('asset-crew').count()) === 0) {
			const toggle = row.getByRole('button', { name: 'Afficher les utilisateurs associés' })
			if ((await toggle.count()) > 0) await toggle.click()
		}
		if (present) await expect(row.getByText(USER)).toBeVisible({ timeout: 1000 })
		else await expect(row.getByText(USER)).toHaveCount(0, { timeout: 1000 })
	}).toPass({ timeout: 10_000 })
}

test('a Moyen takes a person, then another Moyen takes them over, all by keyboard', async ({
	page,
}) => {
	const { nameA, nameB, rowA, rowB } = await setUpTwoMoyens(page)
	await page.getByRole('button', { name: 'Modifier' }).click()
	await expect(page.getByTestId('pool-member-row')).toBeVisible()
	await capturePanel(page, '1048-1-apres')

	// Reach the button by Tab from the Moyen's drag handle: no pointer at all.
	const assignA = page.getByRole('button', { name: `Affecter une personne à ${nameA}` })
	await expect(assignA).toBeVisible()
	await rowA.getByRole('button', { name: 'Déplacer' }).focus()
	await expect(async () => {
		await page.keyboard.press('Tab')
		await expect(assignA).toBeFocused({ timeout: 200 })
	}).toPass({ timeout: 5000 })

	await page.keyboard.press('Enter')
	const search = page.getByRole('combobox', { name: 'Affecter une personne' })
	await expect(search).toBeFocused()
	await search.pressSequentially('e2e')
	await expect(page.getByRole('option', { name: USER })).toHaveAttribute('aria-selected', 'true')
	await capturePanel(page, '1048-2-liste')
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('Enter')

	await expect(page.getByTestId('assign-picker')).toHaveCount(0)
	await expect(assignA).toBeFocused()
	await expect(page.getByTestId('pool-member-row').filter({ hasText: USER })).toHaveCount(0)
	await expectCrewMember(rowA, true)

	// Échap closes without changing anything, and focus comes back.
	const assignB = page.getByRole('button', { name: `Affecter une personne à ${nameB}` })
	await assignB.focus()
	await page.keyboard.press('Enter')
	await expect(
		page.getByRole('option', { name: new RegExp(`^${USER} ?sur ${nameA}$`) }),
	).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('assign-picker')).toHaveCount(0)
	await expect(assignB).toBeFocused()
	await expectCrewMember(rowA, true)

	// The person aboard A is offered with A's name; choosing moves them to B.
	await page.keyboard.press('Enter')
	await page.keyboard.press('Enter')
	await expectCrewMember(rowB, true)
	await expectCrewMember(rowA, false)

	// B's own crew is not offered back to B: nobody is left to assign.
	await assignB.focus()
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('assign-picker')).toContainText('Personne à affecter')

	// A click elsewhere closes the list: the map search button opens its field, focused.
	const mapSearch = page.getByRole('combobox', { name: 'Rechercher un lieu ou une entité' })
	await page.getByRole('button', { name: 'Rechercher sur la carte' }).click()
	await expect(page.getByTestId('assign-picker')).toHaveCount(0)
	await expect(mapSearch).toBeFocused()
})

test.describe('by touch', () => {
	test.use({ hasTouch: true })

	test('a person joins a new temporary Moyen, then a Moyen and its menu take them over', async ({
		page,
	}) => {
		const { teamName, nameA, nameB, rowA, rowB } = await setUpTwoMoyens(page)
		await page.getByRole('button', { name: 'Modifier' }).tap()

		// From the person: Moyens by Team, then « Nouveau Moyen temporaire ».
		await page.getByRole('button', { name: `Affecter ${USER}`, exact: true }).tap()
		const picker = page.getByTestId('assign-picker')
		await expect(picker.getByText(teamName)).toBeVisible()
		await expect(page.getByRole('option', { name: nameA })).toBeVisible()
		await capturePanel(page, '1048-3-depuis-personne')
		await page.getByRole('option', { name: 'Nouveau Moyen temporaire' }).tap()
		await expect(page.getByTestId('asset-row')).toHaveCount(3)

		// From a Moyen, in edit mode: the button needs no hover.
		await page.getByRole('button', { name: `Affecter une personne à ${nameA}` }).tap()
		await page.getByRole('option', { name: new RegExp(`^${USER}`) }).tap()
		await expectCrewMember(rowA, true)
		// Leaving a temporary Moyen without history removes it, as the drag does.
		await expect(page.getByTestId('asset-row')).toHaveCount(2)

		// Outside edit mode: the « … » menu of the Moyen. Neither tap selects the Moyen.
		await page.getByRole('button', { name: 'Terminer', exact: true }).tap()
		// The « … » shows on focus (no hover on a touch screen).
		const menuB = rowB.getByRole('button', { name: `Actions du moyen ${nameB}` })
		await menuB.focus()
		await menuB.tap()
		await page.getByRole('menuitem', { name: 'Affecter une personne' }).tap()
		await expect(page.getByRole('combobox', { name: 'Affecter une personne' })).toBeFocused()
		await page.getByRole('option', { name: new RegExp(`^${USER}`) }).tap()
		await expectCrewMember(rowB, true)
		await expectCrewMember(rowA, false)
		await expect(rowB.getByRole('checkbox', { name: nameB })).not.toBeChecked()
	})
})
