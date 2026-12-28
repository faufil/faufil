import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { psql } from './psql'
import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

test.use({ locale: 'fr-FR' })

// The space each Organisation uses, in the instance directory and on its fiche, captured
// next to design-refs/1729-fichiers-consommation 05-instance.png. Stored bytes are seeded in SQL,
// like organization-consumption.spec.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/1729-fichiers-consommation/impl',
)
const MB = 1024 * 1024

async function createOperation(page: Page, organizationId: string, name: string): Promise<string> {
	await page.goto(`/organizations/${organizationId}/operations`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(name)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
	return psql(
		`select id from operations where owning_organization_id = '${organizationId}' and name = '${name}'`,
	)
}

// One photo of `photoMb` and one Calque lié of `layerMb`.
function store(operationId: string, photoMb: number, layerMb: number) {
	const layerId = crypto.randomUUID()
	psql(`
		insert into message_attachments (id, operation_id, target_type, mime_type, size)
		values ('${crypto.randomUUID()}', '${operationId}', 'operation', 'image/webp', ${Math.round(photoMb * MB)});
		insert into layers (id, operation_id, name) values ('${layerId}', '${operationId}', 'Cadastre');
		insert into layer_links (layer_id, operation_id, source_kind, source_format, size_bytes, status)
		values ('${layerId}', '${operationId}', 'file', 'geojson', ${Math.round(layerMb * MB)}, 'ready');`)
}

test('Administration d’instance : espace utilisé par Organisation', async ({ page }) => {
	test.setTimeout(300_000)
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const suffix = crypto.randomUUID().slice(0, 4)
	const paid = await createOrgAndEnter(page, `Secours du Val ${suffix}`)
	store(await createOperation(page, paid.organizationId, 'Veille crue du Rhône'), 120, 183.6)
	store(await createOperation(page, paid.organizationId, 'Recherche plateau est'), 4, 2)
	psql(`update organizations set tier = 'PAID' where id = '${paid.organizationId}'`)

	await page.goto('/organizations')
	const trial = await createOrgAndEnter(page, `Marais Vivants ${suffix}`)
	store(await createOperation(page, trial.organizationId, 'Essai Marais Vivants'), 31.1, 12)
	// The e2e user is provisioned as an Instance Manager.
	psql(`update organizations set tier = 'TRIAL' where id = '${trial.organizationId}'`)

	await page.goto('/instance-admin/organizations')
	await page.getByLabel('Trier par').selectOption('storage')
	await expect(page).toHaveURL('/instance-admin/organizations?sort=storage')
	// The list shows 100 rows at a time: narrow it to this run's two Organisations.
	const search = page.getByRole('searchbox', { name: 'Nom ou tag' })
	await search.fill(suffix)

	const paidRow = page.getByRole('row').filter({ hasText: `Secours du Val ${suffix}` })
	const trialRow = page.getByRole('row').filter({ hasText: `Marais Vivants ${suffix}` })
	// The directory lists every Organisation of the shared dev database: give it time.
	await expect(paidRow).toContainText('309,6 Mo', { timeout: 120_000 })
	await expect(trialRow.getByRole('meter', { name: '43,1 Mo sur 50 Mo' })).toBeVisible()

	// The sort survives a reload: it lives in the address.
	await page.reload()
	await expect(page.getByLabel('Trier par')).toHaveValue('storage')
	await search.fill(suffix)
	await expect(paidRow).toBeVisible({ timeout: 120_000 })
	await paidRow.scrollIntoViewIfNeeded()
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '05-instance.png'), animations: 'disabled' })

	// The fiche shows the space it uses, with the same total (mockup admin-03).
	await trialRow.getByRole('link', { name: `Marais Vivants ${suffix}` }).click()
	await expect(page.getByRole('heading', { name: `Marais Vivants ${suffix}` })).toBeVisible()
	const space = page.getByRole('region', { name: 'Espace utilisé' })
	await expect(space.getByText('43,1 Mo sur 50 Mo')).toBeVisible()
	await expect(page.getByRole('link', { name: 'Essai Marais Vivants' })).toHaveAttribute(
		'href',
		/\/instance-admin\/operations\//,
	)
	await page.waitForTimeout(300)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '05b-instance-fiche.png'),
		animations: 'disabled',
		fullPage: true,
	})
})
