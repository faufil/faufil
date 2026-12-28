import { expect, test } from '@playwright/test'

import { psql } from './psql'
import { createOrgAndEnter, loginAsNewUser, signUpTestUser } from './test-helpers'

// An Agent is brought in from « Inviter > Un agent », and its technical address
// is shown nowhere: Personnes says who created it, Participants its Organization Role.
test('an Agent shows who created it in Personnes and its role in Participants', async ({
	page,
}) => {
	const { email } = await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(page, 'E2E Agents Org')

	const agentName = `E2E Agent ${crypto.randomUUID().slice(0, 8)}`
	const { email: agentEmail } = await signUpTestUser(agentName)
	psql(`insert into agents (user_id, created_by_user_id)
		select a.id, m.id from users a, users m
		where a.email = '${agentEmail}' and m.email = '${email}'`)

	await page.getByRole('link', { name: 'Personnes' }).click()
	await page.getByRole('button', { name: 'Inviter' }).click()
	await page.getByRole('menuitem', { name: /Un agent/ }).click()
	const dialog = page.getByRole('dialog')
	await dialog.getByLabel('Agent', { exact: true }).selectOption({ label: agentName })
	await dialog.getByLabel('Rôle').selectOption('EDITOR')
	await dialog.getByRole('button', { name: 'Ajouter un agent' }).click()

	const agentRow = page.getByRole('row').filter({ hasText: agentName })
	await expect(agentRow.getByText('Créé par E2E Test User, Gestionnaire d’instance')).toBeVisible()
	await expect(page.getByText(agentEmail)).toHaveCount(0)
	await page.getByText('Agents 1').click()
	await expect(page.getByRole('row').filter({ hasText: email })).toHaveCount(0)
	await expect(agentRow).toBeVisible()

	const opName = `E2E Agents Op ${crypto.randomUUID()}`
	await page.getByRole('link', { name: 'Opérations' }).click()
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name: opName, exact: true })).toBeVisible()
	const operationId = psql(`select id from operations where name = '${opName}'`)
	psql(`insert into operation_members (id, operation_id, user_id, organization_id, role)
		select gen_random_uuid(), '${operationId}', id, '${organizationId}', 'MEMBER'
		from users where email = '${agentEmail}'`)

	await page.goto(`/operations/${operationId}/parametres/participants`)
	const participant = page.getByRole('row').filter({ hasText: agentName })
	await expect(participant.getByText('Organisation : Éditeur')).toBeVisible()
	await expect(participant.getByText('Agent', { exact: true })).toBeVisible()
	await expect(participant.getByRole('button', { name: `Rôle de ${agentName}` })).toHaveText(
		'Membre',
	)
	await expect(page.getByText(agentEmail)).toHaveCount(0)
})
