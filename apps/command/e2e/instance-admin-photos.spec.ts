import path from 'node:path'
import { type Browser, type Page, expect, test } from '@playwright/test'

import { openAddPeople } from './add-people-helpers'
import { psql } from './psql'
import { loginAsNewUser, reportPosition } from './test-helpers'

test.use({ locale: 'fr-FR' })
// The shared dev database holds many users from past runs: the lists get a long first wait.
test.setTimeout(400_000)
const SLOW = { timeout: 120_000 }

// The photo of each person in the Instance administration and in « Ajouter des
// personnes », and the Organisations of each person in the Utilisateurs list. Three fictional
// people: Claire (photo, one Organisation with a logo), Bastien (photo, two Organisations, one
// without logo) and Inès (no photo, three Organisations). Captures in light and dark.
const AVATAR = path.join(__dirname, 'fixtures', 'avatar.png')
const CAPTURES = path.join(__dirname, '../../../docs/design-refs/2831-photos-administration/impl')
const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`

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

// A square logo drawn in the page, uploaded like the Organisation settings do.
async function uploadLogo(page: Page): Promise<string> {
	return page.evaluate(async (url) => {
		const canvas = document.createElement('canvas')
		canvas.width = 128
		canvas.height = 128
		const context = canvas.getContext('2d') as CanvasRenderingContext2D
		context.fillStyle = '#b42318'
		context.fillRect(0, 0, 128, 128)
		context.fillStyle = '#ffffff'
		context.fillRect(52, 20, 24, 88)
		context.fillRect(20, 52, 88, 24)
		const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b as Blob)))
		const body = new FormData()
		body.set('file', new File([blob], 'logo.png', { type: 'image/png' }))
		const response = await fetch(`${url}/api/uploads`, {
			method: 'POST',
			credentials: 'include',
			body,
		})
		return ((await response.json()) as { url: string }).url
	}, API_URL)
}

async function setProfilePhoto(page: Page) {
	await page.goto('/profile')
	const chooser = page.waitForEvent('filechooser')
	await page.getByRole('button', { name: 'Changer la photo' }).click()
	await (await chooser).setFiles(AVATAR)
	await expect(page.getByRole('button', { name: 'Retirer la photo' })).toBeVisible()
}

async function newPerson(browser: Browser, name: string, withPhoto: boolean) {
	const context = await browser.newContext({ locale: 'fr-FR' })
	const page = await context.newPage()
	await loginAsNewUser(page, name)
	await expect(page).toHaveURL('/')
	if (withPhoto) await setProfilePhoto(page)
	return { page, userId: psql(`select id from users where name = '${name}'`) }
}

async function organization(page: Page, name: string, logoUrl: string | null = null) {
	const tag = `T${crypto.randomUUID().slice(0, 5).toUpperCase()}`
	return trpc<{ id: string; betterAuthOrganizationId: string }>(
		page,
		'organization.create',
		{ name, tag, logoUrl: logoUrl ?? undefined },
		true,
	)
}

async function captureBoth(page: Page, name: string, ready: () => Promise<void> = async () => {}) {
	for (const theme of ['light', 'dark'] as const) {
		await page.evaluate((value) => localStorage.setItem('faufil-theme', value), theme)
		await page.reload()
		await ready()
		await page.waitForLoadState('networkidle')
		await page.mouse.move(1430, 890)
		await page.waitForTimeout(400)
		await page.screenshot({ path: `${CAPTURES}/${name}-${theme}.png`, fullPage: false })
	}
	await page.evaluate(() => localStorage.setItem('faufil-theme', 'light'))
}

test('photos and Organisations in the Instance administration', async ({ page, browser }) => {
	// Letters outside hexadecimal, so the search never matches a random e2e address.
	const suffix = Array.from(
		{ length: 5 },
		() => 'ghjkmnpqrstvwxyz'[Math.floor(Math.random() * 16)],
	).join('')
	const claireName = `Claire Vernet ${suffix}`
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page, claireName)
	await expect(page).toHaveURL('/')
	await setProfilePhoto(page)
	const claireId = psql(`select id from users where name = '${claireName}'`)

	const logo = await uploadLogo(page)
	const secours = await organization(page, 'Secours Alpins Isère', logo)
	const operation = await trpc<{ id: string }>(
		page,
		'operation.create',
		{ name: 'Recherche col de la Croix', owningOrganizationId: secours.id, type: 'REAL' },
		true,
	)

	const bastien = await newPerson(browser, `Bastien Roux ${suffix}`, true)
	await organization(bastien.page, 'Nivoliers du Vercors')
	const ines = await newPerson(browser, `Inès Garnier ${suffix}`, false)
	for (const name of ['Pisteurs de Chartreuse', 'Club alpin Grenoble', 'Radio Belledonne']) {
		await organization(ines.page, name)
	}
	// Hugo: no Organisation at all, « Aucune ».
	await newPerson(browser, `Hugo Lemaire ${suffix}`, false)
	for (const userId of [bastien.userId, ines.userId]) {
		psql(
			`insert into auth_members (id, organization_id, user_id, role, organization_role, membership_status, created_at)
			 values ('${crypto.randomUUID()}', '${secours.betterAuthOrganizationId}', '${userId}', 'member', 'MEMBER', 'ACTIVE', now())`,
		)
	}

	// Terrain: Claire on a Moyen of the active Operation, with a position.
	const types = await trpc<{ id: string }[]>(page, 'assetType.list', { operationId: operation.id })
	const statuses = await trpc<{ id: string; code: string }[]>(page, 'assetStatus.list', {
		operationId: operation.id,
	})
	const asset = await trpc<{ id: string }>(
		page,
		'asset.create',
		{
			name: 'Équipe cynophile 1',
			assetTypeId: types[0]?.id,
			organizationId: secours.id,
			operationId: operation.id,
			statusId: statuses.find((status) => status.code === 'active')?.id,
		},
		true,
	)
	await trpc(page, 'operation.update', { id: operation.id, status: 'ACTIVE' }, true)
	await trpc(
		page,
		'assignment.assign',
		{ operationId: operation.id, userId: claireId, assetId: asset.id },
		true,
	)
	await reportPosition(page, operation.id, { lat: 45.2, lon: 5.9, accuracy: 8 })

	await page.goto('/instance-admin/users')
	await expect(page.getByRole('table')).toBeVisible(SLOW)
	await page.getByRole('searchbox', { name: 'Nom ou e-mail' }).fill(suffix)
	await expect(page.getByRole('row')).toHaveCount(5, SLOW)
	const bastienRow = page.getByRole('row').filter({ hasText: 'Bastien Roux' })
	await expect(bastienRow.getByRole('link', { name: 'Nivoliers du Vercors' })).toBeVisible()
	await expect(bastienRow.getByRole('link', { name: 'Secours Alpins Isère' })).toBeVisible()
	await expect(page.getByRole('row').filter({ hasText: 'Inès Garnier' })).toContainText('4')
	await expect(page.getByRole('row').filter({ hasText: 'Hugo Lemaire' })).toContainText('Aucune')
	await expect(bastienRow.getByTestId('person-avatar').locator('img')).toBeVisible()
	await captureBoth(page, 'utilisateurs', async () => {
		await expect(page.getByRole('table')).toBeVisible(SLOW)
		await page.getByRole('searchbox', { name: 'Nom ou e-mail' }).fill(suffix)
		await expect(page.getByRole('row')).toHaveCount(5, SLOW)
	})

	await page.goto(`/instance-admin/users/${bastien.userId}`)
	await expect(page.getByRole('heading', { name: `Bastien Roux ${suffix}` })).toBeVisible(SLOW)
	await captureBoth(page, 'fiche-utilisateur')

	await page.goto(`/instance-admin/organizations/${secours.id}`)
	await expect(page.getByText(`Inès Garnier ${suffix}`)).toBeVisible(SLOW)
	await captureBoth(page, 'fiche-organisation')

	await page.goto(`/instance-admin/operations/${operation.id}`)
	await expect(page.getByRole('listitem').filter({ hasText: claireName })).toBeVisible(SLOW)
	await captureBoth(page, 'fiche-operation')

	await page.goto(`/instance-admin/operations/${operation.id}/journal`)
	await expect(page.getByText(claireName).first()).toBeVisible(SLOW)
	await captureBoth(page, 'journal-operation')

	await page.goto(`/instance-admin/field-supervision?operationId=${operation.id}`)
	await expect(page.getByRole('link', { name: claireName })).toBeVisible(SLOW)
	await captureBoth(page, 'terrain')

	// The shared database holds rows of other runs dated later: the Registre is narrowed to
	// Claire's own, as the Acteur filter does, by rewriting the request.
	await page.route(/\/trpc\/[^?]*instanceAdmin\.listAuditLog/, (route) => {
		const url = new URL(route.request().url())
		const procedures = url.pathname.split('/trpc/')[1]?.split(',') ?? []
		const input = JSON.parse(url.searchParams.get('input') ?? '{}')
		procedures.forEach((name, index) => {
			if (name === 'instanceAdmin.listAuditLog')
				input[index] = { ...input[index], actorUserId: claireId }
		})
		url.searchParams.set('input', JSON.stringify(input))
		return route.continue({ url: url.toString() })
	})
	await page.goto('/instance-admin/journal/registry')
	await expect(page.getByRole('table').getByText(claireName).first()).toBeVisible(SLOW)
	await captureBoth(page, 'registre')
	await page.unroute(/\/trpc\/[^?]*instanceAdmin\.listAuditLog/)

	for (const theme of ['light', 'dark'] as const) {
		await page.evaluate((value) => localStorage.setItem('faufil-theme', value), theme)
		await page.goto(`/operations/${operation.id}/parametres/participants`)
		const window = await openAddPeople(page)
		await expect(window.getByText(`Inès Garnier ${suffix}`)).toBeVisible(SLOW)
		await expect(window.getByTestId('person-avatar').locator('img').first()).toBeVisible()
		await page.mouse.move(1430, 890)
		await page.waitForTimeout(400)
		await page.screenshot({ path: `${CAPTURES}/ajouter-des-personnes-${theme}.png` })
	}
	await page.evaluate(() => localStorage.setItem('faufil-theme', 'light'))
})
