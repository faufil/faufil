import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// In compact view the Coordination panel's header (title, chips + filter,
// column header, Team headers) is squeezed so more Moyens fit on a 1440 × 900 screen:
// at least 22 of 30 Moyens in 3 Teams, entirely visible without scrolling.

const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`

// Same raw tRPC HTTP protocol as `reportPosition` (no transformer): a query reads its
// input from `?input=`, a mutation from the POST body. Run inside the page so the
// session cookie goes along.
async function trpc<T>(page: Page, path: string, input: unknown, mutation = false): Promise<T> {
	return page.evaluate(
		async ([url, procedure, body, isMutation]) => {
			const response = isMutation
				? await fetch(`${url}/trpc/${procedure}`, {
						method: 'POST',
						credentials: 'include',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify(body),
					})
				: await fetch(
						`${url}/trpc/${procedure}?input=${encodeURIComponent(JSON.stringify(body))}`,
						{ credentials: 'include' },
					)
			if (!response.ok) throw new Error(`${procedure}: ${response.status}`)
			return (await response.json()).result.data
		},
		[API_URL, path, input, mutation] as const,
	) as Promise<T>
}

async function seedThirtyAssets(page: Page, organizationId: string, operationId: string) {
	const types = await trpc<{ id: string }[]>(page, 'assetType.list', { operationId })
	const statuses = await trpc<{ id: string }[]>(page, 'assetStatus.list', { operationId })
	for (let teamIndex = 1; teamIndex <= 3; teamIndex++) {
		const team = await trpc<{ id: string }>(
			page,
			'team.create',
			{ name: `Équipe ${teamIndex}`, operationId, organizationId },
			true,
		)
		for (let assetIndex = 1; assetIndex <= 10; assetIndex++) {
			await trpc(
				page,
				'asset.create',
				{
					name: `Moyen ${teamIndex}-${assetIndex}`,
					assetTypeId: types[0]?.id,
					statusId: statuses[0]?.id,
					organizationId,
					operationId,
					teamId: team.id,
				},
				true,
			)
		}
	}
}

// First row's top, and how many rows sit wholly inside the panel's scroll area.
async function measureRows(page: Page) {
	return page.evaluate(() => {
		const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="asset-row"]')]
		let scroller: HTMLElement | null = rows[0]?.parentElement ?? null
		while (scroller && getComputedStyle(scroller).overflowY !== 'auto') {
			scroller = scroller.parentElement
		}
		if (!scroller || rows.length === 0) throw new Error('no asset rows')
		const box = scroller.getBoundingClientRect()
		const visible = rows.filter((row) => {
			const rect = row.getBoundingClientRect()
			return rect.top >= box.top && rect.bottom <= box.bottom
		}).length
		return { firstRowTop: Math.round(rows[0].getBoundingClientRect().top), visible }
	})
}

test('compact view shows at least 22 of 30 Moyens at 1440 × 900', async ({ page }, testInfo) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	const { organizationId } = await createOrgAndEnter(page, 'E2E Compact Org')

	const opName = `E2E Compact Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	const operationId = new URL(page.url()).pathname.split('/')[2] as string

	await seedThirtyAssets(page, organizationId, operationId)
	await page.reload()
	await expect(page.getByTestId('asset-row')).toHaveCount(30)

	const detailed = await measureRows(page)
	await page.screenshot({ path: testInfo.outputPath('detailed.png') })

	await page.getByRole('button', { name: "Options d'affichage" }).click()
	await page.getByRole('menuitem', { name: 'Affichage compact' }).click()
	const compact = await measureRows(page)
	await page.screenshot({ path: testInfo.outputPath('compact.png') })

	testInfo.annotations.push({
		type: 'measure',
		description: `detailed ${JSON.stringify(detailed)} · compact ${JSON.stringify(compact)}`,
	})
	console.log(`detailed=${JSON.stringify(detailed)} compact=${JSON.stringify(compact)}`)
	expect(compact.visible).toBeGreaterThanOrEqual(22)
})
