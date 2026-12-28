import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// Captures of the "Invitations et QR codes" tab and of the "QR code prêt"
// screen, compared by hand with docs/design-refs/1602-parametres-organisation/
// renders/op-04 and op-05 before the PR (see the PR body), and the check that the
// printed QR code fits on one A4 page in French and in English.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'1602-parametres-organisation',
	'impl',
)
test.use({ locale: 'fr-FR', viewport: { width: 1440, height: 900 } })

const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`
const OPERATION_NAME = 'Comptage Wetlands, Grand Parc Miribel-Jonage'

async function mutate<T>(page: Page, procedure: string, input: unknown): Promise<T> {
	const result = await page.evaluate(
		async ([url, name, body]) => {
			const response = await fetch(`${url}/trpc/${name}`, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body),
			})
			return { status: response.status, json: await response.json() }
		},
		[API_URL, procedure, input] as const,
	)
	expect(result.status, JSON.stringify(result.json)).toBe(200)
	return result.json.result.data as T
}

// Page count of the PDF Chromium prints for the current page, on A4.
async function printedA4PageCount(page: Page): Promise<number> {
	const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true })
	return (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length
}

test('captures the invitations tab and the QR code ready screen', async ({ page }) => {
	await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(page, 'Secours du Val')
	const operation = await mutate<{ id: string }>(page, 'operation.create', {
		name: OPERATION_NAME,
		owningOrganizationId: organizationId,
		type: 'TRAINING',
	})
	await mutate(page, 'operationJoinLink.create', {
		operationId: operation.id,
		role: 'MEMBER',
		organizationId,
	})
	await mutate(page, 'operationJoinLink.create', { operationId: operation.id, role: 'OBSERVER' })
	for (const [email, role] of [
		['paul.fabre@example.org', 'MEMBER'],
		['awa.diallo@example.org', 'EDITOR'],
	] as const) {
		await mutate(page, 'operationInvitation.create', {
			operationId: operation.id,
			email,
			role,
			organizationId,
		})
	}

	await page.goto(`/operations/${operation.id}`)
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	await page
		.getByRole('navigation', { name: 'Paramètres' })
		.getByRole('link', { name: 'Participants' })
		.click()

	await page.getByRole('tab', { name: /Invitations et QR codes/ }).click()
	await page.getByRole('button', { name: 'Afficher' }).first().click() // MEMBER, seeded first

	const ready = page.getByRole('dialog', { name: 'QR code prêt' })
	await expect(ready.getByRole('img', { name: 'QR code du lien de jointure' })).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'op-04-qr-code-pret.png') })

	await ready.getByRole('button', { name: 'Plein écran' }).click()
	await expect(page.getByTestId('join-link-fullscreen')).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'op-04-plein-ecran.png') })
	await page.keyboard.press('Escape')
	await expect(ready).toBeVisible()

	await page.emulateMedia({ media: 'print' })
	await expect(page.getByTestId('join-link-print-sheet')).toContainText(OPERATION_NAME)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'op-04-impression.png'), fullPage: true })
	expect(await printedA4PageCount(page)).toBe(1)
	await page.emulateMedia({ media: 'screen' })

	await ready.getByRole('button', { name: 'Terminé' }).click()
	await page.getByRole('tab', { name: /Invitations et QR codes/ }).click()
	await expect(page.getByText('Liens de démonstration')).toBeVisible()
	await expect(page.getByText('paul.fabre@example.org')).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'op-05-invitations-et-qr-codes.png') })

	// The same print in English.
	await page.getByRole('button', { name: 'Langue' }).click()
	await page.getByRole('menuitem', { name: /English/ }).click()
	await page.getByRole('button', { name: 'Show' }).first().click()
	const readyEn = page.getByRole('dialog', { name: 'QR code ready' })
	await expect(readyEn.getByText('Valid until the operation closes')).toBeVisible()
	await page.emulateMedia({ media: 'print' })
	await expect(page.getByTestId('join-link-print-sheet')).toContainText('Scan with the camera')
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'op-04-impression-en.png'),
		fullPage: true,
	})
	expect(await printedA4PageCount(page)).toBe(1)
})
