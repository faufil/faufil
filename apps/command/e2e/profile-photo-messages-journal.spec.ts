import path from 'node:path'
import { type Browser, type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The photos in Messages and the Journal, with three people: the caller (photo),
// a field member on « Binôme Laval » (photo) and another Coordination member (no photo, so
// initials). The captures are compared by hand with
// docs/design-refs/1998-photos-profil/renders/09-messages.png and 10-journal.png.
const AVATAR = path.join(__dirname, 'fixtures', 'avatar.png')
const CAPTURES = path.join(__dirname, '../../../docs/design-refs/1998-photos-profil/impl')
const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`
const UPLOADED = /\/api\/uploads\/files\//

// Same raw tRPC HTTP protocol as equipes-compact-header.spec.ts (no transformer), run
// inside the page so the session cookie goes along.
async function trpc<T>(page: Page, procedure: string, input: unknown, mutation = false) {
	return page.evaluate(
		async ([url, name, body, isMutation]) => {
			const response = isMutation
				? await fetch(`${url}/trpc/${name}`, {
						method: 'POST',
						credentials: 'include',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify(body),
					})
				: await fetch(`${url}/trpc/${name}?input=${encodeURIComponent(JSON.stringify(body))}`, {
						credentials: 'include',
					})
			if (!response.ok) throw new Error(`${name}: ${response.status} ${await response.text()}`)
			return (await response.json()).result?.data
		},
		[API_URL, procedure, input, mutation] as const,
	) as Promise<T>
}

async function setProfilePhoto(page: Page) {
	await page.goto('/profile')
	const fileChooserPromise = page.waitForEvent('filechooser')
	await page.getByRole('button', { name: 'Changer la photo' }).click()
	await (await fileChooserPromise).setFiles(AVATAR)
	await expect(page.getByRole('button', { name: 'Retirer la photo' })).toBeVisible()
}

async function newPerson(browser: Browser, name: string) {
	const context = await browser.newContext({ locale: 'fr-FR' })
	const page = await context.newPage()
	await loginAsNewUser(page, name)
	await expect(page).toHaveURL('/')
	return page
}

async function capture(page: Page, name: string, width: number) {
	await page.mouse.move(1400, 880)
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
	await page.waitForTimeout(300)
	await page.screenshot({
		path: `${CAPTURES}/${name}.png`,
		clip: { x: 0, y: 0, width, height: 760 },
	})
}

test('Messages and the Journal show who wrote, with their photo or initials', async ({
	page,
	browser,
}) => {
	// Three people log in and two upload a photo before the first check.
	test.setTimeout(150_000)
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page, 'Claire Vernet')
	await expect(page).toHaveURL('/')
	await setProfilePhoto(page)
	await page.goto('/')
	const { organizationId } = await createOrgAndEnter(page, 'E2E Photos Messages Org')
	const opName = `E2E Photos Messages Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	const workspace = page.url()
	const operationId = new URL(workspace).pathname.split('/')[2] as string

	const [assetType] = await trpc<{ id: string }[]>(page, 'assetType.list', { operationId })
	const statuses = await trpc<{ id: string; color: string }[]>(page, 'assetStatus.list', {
		operationId,
	})
	const [status] = statuses
	const laval = await trpc<{ id: string }>(
		page,
		'asset.create',
		{
			name: 'Binôme Laval',
			assetTypeId: assetType?.id,
			statusId: status?.id,
			organizationId,
			operationId,
		},
		true,
	)
	const link = (role: 'MEMBER' | 'EDITOR') =>
		trpc<{ id: string }>(
			page,
			'operationJoinLink.create',
			{ operationId, role, organizationId },
			true,
		)
	const fieldLink = await link('MEMBER')
	const editorLink = await link('EDITOR')

	const field = await newPerson(browser, 'Marion Peyre')
	await setProfilePhoto(field)
	await trpc(field, 'operationJoinLink.join', { id: fieldLink.id }, true)
	const editor = await newPerson(browser, 'Bastien Oller')
	await trpc(editor, 'operationJoinLink.join', { id: editorLink.id }, true)

	const members = await trpc<{ userId: string; userName: string }[]>(page, 'operationMember.list', {
		operationId,
	})
	const marion = members.find((member) => member.userName === 'Marion Peyre')
	await trpc(
		page,
		'assignment.assign',
		{ operationId, userId: marion?.userId, assetId: laval.id },
		true,
	)

	const toLaval = (text: string) => ({
		operationId,
		targetType: 'asset',
		targetAssetId: laval.id,
		text,
	})
	await trpc(editor, 'message.send', toLaval('Fumée signalée au bois de Laval.'), true)
	await trpc(field, 'message.send', toLaval('On y va, 20 minutes à pied.'), true)
	await trpc(page, 'message.send', toLaval('Merci. Restez dos au vent.'), true)
	await trpc(field, 'message.send', toLaval('Bien reçu.'), true)

	// Messages: the Moyen is its icon in the list and the header, never initials; its crew
	// is stacked in the header; every author but the caller has a photo or initials.
	await page.goto(workspace)
	await page.getByRole('link', { name: /^Messages\b/ }).click()
	const lavalThread = page.getByRole('button', { name: /Binôme Laval/ })
	await lavalThread.click()
	await expect(lavalThread.getByTestId('asset-avatar')).toBeVisible()
	const header = page
		.locator('div.border-b')
		.filter({ has: page.getByRole('button', { name: 'Rechercher dans le fil' }) })
	await expect(header.getByTestId('asset-avatar')).toBeVisible()
	await expect(header.getByTestId('crew-avatars')).toHaveAttribute('title', 'Marion Peyre')
	const conversation = page.getByRole('log')
	await expect(conversation.getByText('Bien reçu.')).toBeVisible()
	const fieldHeader = conversation.getByText('Marion Peyre', { exact: true }).first()
	await expect(fieldHeader).toHaveClass(/font-semibold/)
	await expect(conversation.getByTestId('person-avatar').locator('img').first()).toHaveAttribute(
		'src',
		UPLOADED,
	)
	// Bastien has no photo: his initials, 20 px, before his name under his bubble.
	await expect(conversation.getByTestId('person-avatar').filter({ hasText: 'BO' })).toHaveClass(
		/size-5/,
	)
	await capture(page, '2005-messages-clair', 1440)
	await page.evaluate(() => document.documentElement.classList.add('dark'))
	await capture(page, '2005-messages-sombre', 1440)
	await page.evaluate(() => document.documentElement.classList.remove('dark'))

	// Live: another session changes the Moyen's status while Messages stays open.
	const other = statuses.find((candidate) => candidate.color !== status?.color)
	const color = () => header.getByTestId('asset-avatar').evaluate((node) => node.style.color)
	const before = await color()
	await trpc(editor, 'asset.update', { id: laval.id, statusId: other?.id }, true)
	await expect.poll(color).not.toBe(before)

	// Journal: an entry written by hand and the Messages open on their author's photo and bold
	// name; every other automatic entry keeps the gear. A line keeps its height.
	await page.getByRole('link', { name: /^Journal$/ }).click()
	await page.getByPlaceholder('Écrire une entrée…').fill('Fumée au bois de Laval')
	await page.getByRole('button', { name: 'Envoyer', exact: true }).click()
	const rows = page.getByRole('button').filter({ has: page.locator('.font-mono') })
	const manual = rows.filter({ hasText: 'Fumée au bois de Laval' })
	await expect(manual.locator('.font-semibold')).toHaveText('Claire Vernet')
	await expect(manual.getByTestId('person-avatar').locator('img')).toHaveAttribute('src', UPLOADED)
	const message = rows.filter({ hasText: 'On y va, 20 minutes à pied.' })
	await expect(message.locator('.font-semibold')).toHaveText('Marion Peyre')
	await expect(message).not.toContainText('Marion Peyre:')
	await expect(rows.filter({ hasText: 'Fumée signalée' }).getByTestId('person-avatar')).toHaveText(
		'BO',
	)
	const automatic = rows.filter({ has: page.getByLabel('Automatique') }).first()
	await expect(automatic.getByTestId('person-avatar')).toHaveCount(0)
	const height = async (row: typeof manual) => (await row.boundingBox())?.height ?? 0
	// Same height to the pixel: layout gives fractions that differ in the fifth decimal.
	expect(await height(manual)).toBeCloseTo(await height(automatic), 0)
	await capture(page, '2005-journal-clair', 900)
	await page.evaluate(() => document.documentElement.classList.add('dark'))
	await capture(page, '2005-journal-sombre', 900)
})
