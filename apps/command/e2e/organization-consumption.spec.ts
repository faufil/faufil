import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { psql } from './psql'
import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The Consommation page, captured next to design-refs/1729-fichiers-consommation
// 02-consommation.png and 03-essai.png. Stored bytes are seeded in SQL, like layer-import.spec.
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

// Photos and PDF as Message files, Calques as one Calque lié of `layers` MB.
function store(
	operationId: string,
	files: { photos: number; photoMb: number; pdfs: number; pdfMb: number; layers: number },
) {
	const rows: string[] = []
	for (let i = 0; i < files.photos; i++) {
		rows.push(
			`('${crypto.randomUUID()}', '${operationId}', 'operation', 'image/webp', ${Math.round((files.photoMb * MB) / files.photos)})`,
		)
	}
	for (let i = 0; i < files.pdfs; i++) {
		rows.push(
			`('${crypto.randomUUID()}', '${operationId}', 'operation', 'application/pdf', ${Math.round((files.pdfMb * MB) / files.pdfs)})`,
		)
	}
	const layerId = crypto.randomUUID()
	psql(`
		insert into message_attachments (id, operation_id, target_type, mime_type, size) values ${rows.join(', ')};
		insert into layers (id, operation_id, name) values ('${layerId}', '${operationId}', 'Cadastre');
		insert into layer_links (layer_id, operation_id, source_kind, source_format, size_bytes, status)
		values ('${layerId}', '${operationId}', 'file', 'geojson', ${Math.round(files.layers * MB)}, 'ready');`)
}

test('Organization: Consommation, with and without the trial gauge', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)

	const { organizationId } = await createOrgAndEnter(page, 'Secours du Val')
	const veille = await createOperation(page, organizationId, 'Veille crue du Rhône')
	const plateau = await createOperation(page, organizationId, 'Recherche plateau est')
	await createOperation(page, organizationId, 'Exercice de janvier')
	store(veille, { photos: 112, photoMb: 70, pdfs: 9, pdfMb: 12, layers: 132 })
	store(plateau, { photos: 96, photoMb: 50, pdfs: 4, pdfMb: 6, layers: 2.2 })
	psql(`update operations set status = 'ACTIVE' where id = '${veille}';
		update operations set status = 'CLOSED' where id = '${plateau}';`)

	await page.goto(`/organizations/${organizationId}/consumption`)
	await expect(page.getByRole('heading', { name: 'Consommation' })).toBeVisible()
	await expect(page.getByRole('row', { name: /Veille crue du Rhône/ })).toContainText('214 Mo')
	await expect(page.getByRole('row', { name: /Total/ })).toBeVisible()
	await page.waitForTimeout(500)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '02-consommation.png'),
		animations: 'disabled',
	})

	await page.goto('/organizations')
	const trial = await createOrgAndEnter(page, 'Marais Vivants')
	psql(`update organizations set tier = 'TRIAL' where id = '${trial.organizationId}'`)
	const essai = await createOperation(page, trial.organizationId, 'Essai Marais Vivants')
	store(essai, { photos: 52, photoMb: 26, pdfs: 3, pdfMb: 5.1, layers: 12 })
	psql(`update operations set status = 'ACTIVE' where id = '${essai}'`)

	await page.goto(`/organizations/${trial.organizationId}/consumption`)
	await expect(page.getByText('sur 50 Mo')).toBeVisible()
	await expect(page.getByText('Il reste 6,9 Mo, environ 14 photos')).toBeVisible()
	await expect(page.getByRole('meter', { name: 'Espace de l’essai' })).toHaveAttribute(
		'aria-valuetext',
		'43,1 Mo sur 50 Mo',
	)
	await page.waitForTimeout(500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '03-essai.png'), animations: 'disabled' })
})
