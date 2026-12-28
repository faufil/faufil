import { type Page, expect, test } from '@playwright/test'

import { inviteToOperation } from './add-people-helpers'
import { lastEmailLinkFor } from './maildev'
import { createOrgAndEnter, loginAsNewUser, logout, signUpTestUser } from './test-helpers'

// A Member opening an Operation saw « Vous n'avez pas les droits pour
// cette action. » without doing anything: the workspace asked the server for
// things only an Admin or an Editor may read.

const TABS = ['equipes', 'poi', 'routing', 'calques', 'messages', 'files', 'journal', 'parametres']

// Every tRPC answer carrying a FORBIDDEN, whatever the batch it rode in.
function recordForbidden(page: Page): string[] {
	const forbidden: string[] = []
	page.on('response', async (response) => {
		if (!response.url().includes('/trpc/')) return
		if (!(response.headers()['content-type'] ?? '').includes('json')) return
		const body = await response.text().catch(() => '')
		if (body.includes('"FORBIDDEN"')) forbidden.push(response.url())
	})
	return forbidden
}

// Every error toast shown since the page loaded, even one already gone: a check
// of what is on screen at one instant misses a toast that comes a bit later.
async function watchErrorToasts(page: Page) {
	await page.addInitScript(() => {
		const seen: string[] = []
		Object.assign(window, { __errorToasts: seen })
		new MutationObserver(() => {
			for (const toast of document.querySelectorAll('[data-sonner-toast]')) {
				const text = `${toast.getAttribute('data-type')}: ${toast.textContent}`
				if (toast.getAttribute('data-type') === 'error' && !seen.includes(text)) seen.push(text)
			}
		}).observe(document, { subtree: true, childList: true, attributes: true })
	})
}

const errorToasts = (page: Page) =>
	page.evaluate(() => (window as unknown as { __errorToasts: string[] }).__errorToasts)

async function createOperation(page: Page): Promise<string> {
	await createOrgAndEnter(page, 'E2E Access Org')
	const opName = `E2E Access Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	return new URL(page.url()).pathname.split('/')[2]
}

test('a Member goes through every tab without a refused request or an error toast', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const operationId = await createOperation(page)
	const member = await signUpTestUser()

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	await page
		.getByRole('navigation', { name: 'Paramètres' })
		.getByRole('link', { name: 'Participants' })
		.click()
	await inviteToOperation(page, member.email, 'MEMBER')
	await page.getByRole('tab', { name: /Invitations et QR codes/ }).click()
	await expect(page.getByText(member.email)).toBeVisible()

	await logout(page)
	await page.getByLabel('Email').fill(member.email)
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(member.password)
	await page.getByRole('button', { name: 'Se connecter' }).click()
	await expect(page).toHaveURL('/')
	await page.goto(await lastEmailLinkFor(member.email))
	await page.getByRole('button', { name: 'Accepter' }).click()
	await expect(page.getByText('Vous avez rejoint cette opération.')).toBeVisible()

	const forbidden = recordForbidden(page)
	await watchErrorToasts(page)
	for (const tab of TABS) {
		await page.goto(`/operations/${operationId}/${tab}`)
		await expect(page).toHaveURL(new RegExp(`/operations/${operationId}/${tab}`))
		// Long enough for every query of the tab to answer.
		await page.waitForTimeout(1500)
		expect(await errorToasts(page), `error toast on ${tab}`).toEqual([])
	}
	expect(forbidden).toEqual([])
})

test('a person outside the Operation sees the access screen at once, without a toast', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const operationId = await createOperation(page)
	await logout(page)

	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await watchErrorToasts(page)
	const opened = Date.now()
	await page.goto(`/operations/${operationId}`)

	await expect(page.getByText('Vous n’avez pas accès à cette opération')).toBeVisible()
	// Without the retries, well under React Query's ~7 s of backoff.
	expect(Date.now() - opened).toBeLessThan(5000)
	await expect(
		page.getByText('Demandez à un Admin de l’opération de vous y ajouter.'),
	).toBeVisible()
	await expect(page.getByRole('button', { name: 'Réessayer' })).toHaveCount(0)
	await expect(page.getByText('FORBIDDEN')).toHaveCount(0)
	await page.waitForTimeout(1500)
	expect(await errorToasts(page)).toEqual([])

	await page.getByRole('link', { name: 'Retour aux organisations' }).click()
	await expect(page).toHaveURL('/')
})
