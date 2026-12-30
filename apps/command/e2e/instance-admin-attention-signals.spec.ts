import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

const execFileAsync = promisify(execFile)

// Every selector below is French — pin the browser's own locale so
// `resolveInitialLocale` (@faufil/i18n) doesn't fall back to whatever the host
// machine's default happens to be (English on some CI/sandbox runners).
test.use({ locale: 'fr-FR' })

// « À traiter ». The capture is compared by hand with
// docs/design-refs/2832-administration-instance-v2/renders/01-main.png.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'2832-administration-instance-v2',
	'impl',
)

interface SeedResult {
	silentOperationName: string
	expiredInviteEmail: string
	orgWithoutOperationName: string
	orgWithoutOperationId: string
}

// Seeds every signal server-side (see the script's own header for why: most of
// this state — a backdated timestamp, an already-expired invite — is out of
// reach of a UI-driven Playwright flow). Runs against the same dev/test
// database `loginAsNewUser`'s own provisioning CLI targets.
async function seedAttentionSignals(): Promise<SeedResult> {
	const { stdout } = await execFileAsync('pnpm', [
		'--filter',
		'@faufil/api',
		'seed:e2e-attention-signals',
	])
	const lastLine = stdout.trim().split('\n').at(-1)
	if (!lastLine) throw new Error('seed:e2e-attention-signals produced no output')
	return JSON.parse(lastLine) as SeedResult
}

test('Administration d’instance : encart « À traiter »', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	const seed = await seedAttentionSignals()

	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/instance-admin')
	await expect(page).toHaveURL('/instance-admin')

	const card = page.getByTestId('attention-signals-card')
	await expect(card.getByRole('heading', { name: 'À traiter' })).toBeVisible()

	// Every seeded signal renders as its own row, each with a working
	// destination button — the shared dev/test database (never reset) may
	// carry other instances of the same signal kinds, so these assertions key
	// on this test's own seeded data rather than exact counts.
	await expect(card.getByText(seed.silentOperationName)).toBeVisible()
	await expect(card.getByRole('link', { name: 'Ouvrir la supervision' }).first()).toBeVisible()
	const silentRow = card.getByRole('listitem').filter({ hasText: seed.silentOperationName }) // number, then title
	await expect(silentRow.locator('span').nth(1)).toHaveText(/^\d+$/)
	await expect(silentRow.getByText(/^Trackers? sans position sur/)).toBeVisible()

	await expect(card.getByText('Émises les', { exact: false })).toBeVisible()
	const reissueLink = card.getByRole('link', { name: 'Réémettre' }).first()
	await expect(reissueLink).toBeVisible()

	await expect(card.getByText(/^Retours? non traités?$/)).toBeVisible()
	await expect(card.getByRole('link', { name: 'Trier les retours' }).first()).toBeVisible()

	await expect(card.getByText(seed.orgWithoutOperationName, { exact: false })).toBeVisible()

	await expect(card.getByText(/^Utilisateurs? sans session/)).toBeVisible()
	await expect(card.getByRole('link', { name: "Voir l'annuaire" }).first()).toBeVisible()

	// "Réémettre" pre-fills the org-invite creation dialog from the expired
	// invite it targets, rather than leaving the operator to retype it — and
	// opening it must not itself create anything without confirmation.
	await reissueLink.click()
	await expect(page).toHaveURL(/\/instance-admin\/organizations\/invitations\?/)
	await expect(page.getByRole('dialog')).toBeVisible()
	await expect(page.getByLabel('E-mail de la personne')).toHaveValue(seed.expiredInviteEmail)

	const seededInviteRow = page.getByText(seed.expiredInviteEmail, { exact: true })
	await expect(seededInviteRow).toHaveCount(1)
	await page.keyboard.press('Escape')
	await expect(page.getByRole('dialog')).toBeHidden()
	await expect(seededInviteRow).toHaveCount(1)

	await page.goto('/instance-admin')
	await expect(card.getByText(seed.silentOperationName)).toBeVisible()
	await card.scrollIntoViewIfNeeded()
	await card.screenshot({ path: path.join(CAPTURE_DIR, 'a-traiter.png') })
})
