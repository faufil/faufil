import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { type Locator, type Page, expect } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { dragOnto } from './drag-helpers'
import { createOrganizationInDialog } from './organization-helpers'

const execFileAsync = promisify(execFile)

// The public sign-up route is 403, so the old
// `POST /api/auth/sign-up/email` path this helper used is gone for good. This helper
// runs in the Playwright process, which has no DB access of its own; it provisions the
// per-test user by spawning the dev-only `provision:e2e-user` CLI (apps/api), which does
// have DB access and creates the user server-side via `auth.api.signUpEmail` — a known
// password, so login below works. No new HTTP surface, so nothing to leak in prod.
//
// Each call still uses a fresh randomised email so specs stay independent under
// `fullyParallel`.
export async function signUpTestUser(name = 'E2E Test User') {
	const email = `e2e-${crypto.randomUUID()}@example.test`
	const password = 'correct-horse-battery-staple'

	try {
		await execFileAsync('pnpm', [
			'--filter',
			'@faufil/api',
			'provision:e2e-user',
			'--email',
			email,
			'--password',
			password,
			'--name',
			name,
		])
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		throw new Error(
			`provisioning the e2e user failed: ${detail} — is Postgres up (docker compose) and migrated? See apps/command/README.md.`,
		)
	}

	return { email, password }
}

export async function loginAsNewUser(page: Page, name?: string) {
	const { email, password } = await signUpTestUser(name)

	await page.goto('/login')
	await page.getByLabel('Email').fill(email)
	// getByRole('textbox', ...), not getByLabel — Radix's tabpanel inherits the
	// "Mot de passe" tab trigger's text as its own accessible name via
	// aria-labelledby, colliding with the password field's identical label.
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(password)
	await page.getByRole('button', { name: 'Se connecter' }).click()

	return { email, password }
}

// Creates an Organization from the landing page and clicks through into it,
// landing on the Operations tab (the bare-URL redirect target). Shared by
// every spec that just needs *some* real Organization to navigate under —
// originally hand-rolled per spec (organization-tab-routes.spec.ts first,
// not-found.spec.ts next), factored out once the second copy showed up.
export async function createOrgAndEnter(
	page: Page,
	namePrefix: string,
): Promise<{ orgName: string; organizationId: string }> {
	const orgName = `${namePrefix} ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	// Bare /organizations/$id redirects to the Operations page.
	await expect(page).toHaveURL(/\/organizations\/[^/]+\/operations$/)
	const organizationId = new URL(page.url()).pathname.split('/')[2]
	return { orgName, organizationId }
}

// Invites a person to the Organization from its "Personnes" page (must
// already be on it) and waits for the pending row to appear. Shared by every
// spec that needs *an* invitee, not the invite flow itself.
export async function inviteOrganizationMember(
	page: Page,
	email: string,
	role: 'ADMIN' | 'EDITOR' | 'MEMBER',
) {
	// « Inviter » is a menu: « Une personne » or « Un agent ».
	await page.getByRole('button', { name: 'Inviter' }).first().click()
	await page.getByRole('menuitem', { name: /Une personne/ }).click()
	const dialog = page.getByRole('dialog')
	await dialog.getByLabel('Adresse e-mail').fill(email)
	await dialog.getByLabel('Rôle').selectOption(role)
	await dialog.getByRole('button', { name: 'Inviter' }).click()
	await expect(page.getByText(email)).toBeVisible()
	await expect(page.getByText('En attente', { exact: true })).toBeVisible()
}

// From an Organization's Operations page, creates an Operation and lands on its
// "Participants" settings sub-section. Returns the settings nav locator so
// callers can reach sibling sub-sections (e.g. "Équipes") without re-deriving it.
export async function createOperationAndGoToMembers(
	page: Page,
	namePrefix: string,
): Promise<{ opName: string; settingsNav: Locator }> {
	const opName = `${namePrefix} ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Participants' }).click()
	return { opName, settingsNav }
}

// Profile is reached through the user menu dropdown (avatar + name in the
// header), not a direct link — matches loginAsNewUser's fixed "E2E Test User"
// signup name.
export async function goToProfile(page: Page) {
	await page.getByRole('button', { name: 'E2E Test User' }).click()
	await page.getByRole('menuitem', { name: 'Paramètres' }).click()
}

export async function logout(page: Page) {
	await page.getByRole('button', { name: 'E2E Test User' }).click()
	await page.getByRole('menuitem', { name: 'Se déconnecter' }).click()
}

// Pin the map's camera through the URL, so a spec that measures pixels is
// measuring against a viewport that cannot move under it.
//
// The map auto-frames on the first Moyen/POI of an Operation that has no saved
// viewport yet (`operation-map.tsx`'s `hasAutoFramedRef` effect — deliberate, and
// documented there). Every map spec creates its entities in a brand-new Operation, so
// that first creation re-centres the camera on the new entity — which is exactly the
// moment these specs try to assert "the marker is where I clicked". It was not a
// projection or anchor bug: measured, the marker landed dead on the pane centre
// (`deltaFromPaneCenter: {x: 0, y: 0}`), i.e. precisely where auto-framing puts it.
//
// `lat`/`lon`/`zoom` in the URL is the app's own persisted-viewport mechanism
// (exercised by map-url-position.spec.ts). Setting it makes `initialCenter`
// defined, which is the documented early-return of that effect — so this suppresses
// the auto-frame through a supported path rather than by defeating the feature.
export async function pinMapViewport(page: Page): Promise<void> {
	const pinned = new URL(page.url())
	pinned.searchParams.set('lat', '48.8566')
	pinned.searchParams.set('lon', '2.3522')
	pinned.searchParams.set('zoom', '14')
	await page.goto(pinned.toString())
	// The zoom control only renders once maplibre has mounted; waiting on it keeps
	// callers from measuring a container that has no camera yet.
	await page.locator('.maplibregl-ctrl-zoom-in').waitFor({ state: 'visible' })
}

// A point on the map that is genuinely the maplibre canvas, not a control
// floating over it.
//
// `map-blank-context-menu` and `map-selection-bar` both aimed 30–40px into the map's
// top-left corner to find "empty map". That corner holds the style-switcher (the
// `lucide-layers` button), so the click went to the control and the canvas never saw
// it — a right-click that opened no menu, and an empty-map click that cleared no
// selection. Nothing about it *looked* like a miss, which is what made it expensive.
//
// The assertion is the point: a control that later grows, or a new one dropped into a
// corner, now fails loudly and says what it hit, instead of silently swallowing the
// gesture again.
export async function mapCanvasPoint(
	page: Page,
	offsetX: number,
	offsetY: number,
): Promise<{ x: number; y: number }> {
	const box = await page.locator('.maplibregl-map').boundingBox()
	if (!box) throw new Error('map not measurable')
	const x = box.x + offsetX
	const y = box.y + offsetY

	const onTop = await page.evaluate(
		(point) => {
			const el = document.elementFromPoint(point.x, point.y)
			if (!el) return 'nothing'
			return el.classList.contains('maplibregl-canvas')
				? 'canvas'
				: `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ').slice(0, 3).join('.')}`
		},
		{ x, y },
	)
	if (onTop !== 'canvas') {
		throw new Error(
			`(${offsetX}, ${offsetY}) into the map is covered by ${onTop}, not the maplibre canvas — the gesture would go to that element instead. Pick a point clear of the map controls.`,
		)
	}
	return { x, y }
}

// Drag a maplibre marker and return once the drag confirmation is up.
// The caller then clicks "Confirmer" or "Annuler" itself; both live in the same popup,
// so waiting for one covers both paths.
//
// Replaces five copy-pasted `dragMarker` helpers that each paced themselves with fixed
// `waitForTimeout`s. maplibre needs several pointer events actually processed for its
// drag-threshold detection; under this suite's concurrency the page can be starved past
// any pause one would have guessed, the gesture never registers, and the spec dies on a
// 30s timeout that says nothing about why. It moved between specs run to run, which is
// what made it read as irreducible flakiness rather than one cause.
//
// Two things make this safe to retry, and the first is why the obvious version is not:
//
//   1. **The destination is absolute.** It is computed ONCE, from the marker's position
//      before any attempt. Retrying a *relative* drag compounds the displacement — a
//      second attempt starts where the first left off and overshoots — which is exactly
//      how an earlier version of this fix made the suite worse (37/38 → 36/38) instead
//      of better. Every attempt here aims at the same point on screen no matter what
//      the previous one did.
//   2. **`mouse.move(..., { steps })` does the interpolation.** Playwright queues those
//      moves through the input pipeline itself rather than a JS loop racing a timer, so
//      the intermediate positions maplibre needs are delivered even when the page is
//      busy — no timing guess left to be wrong.
export async function dragMarkerAwaitingConfirmation(
	page: Page,
	marker: Locator,
	dx: number,
	dy: number,
): Promise<Locator> {
	const startBox = await marker.boundingBox()
	if (!startBox) throw new Error('marker not measurable')
	// Fixed for the whole retry loop.
	const targetX = startBox.x + startBox.width / 2 + dx
	const targetY = startBox.y + startBox.height / 2 + dy

	const confirm = page.getByRole('button', { name: 'Confirmer' })
	await expect(async () => {
		// Re-read the marker each attempt: a previous attempt may have moved it part of
		// the way, and the grab has to start wherever it actually is now.
		const box = await marker.boundingBox()
		if (!box) throw new Error('marker not measurable')
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		await page.mouse.down()
		await page.mouse.move(targetX, targetY, { steps: 20 })
		await page.mouse.up()
		await expect(confirm).toBeVisible({ timeout: 2000 })
	}).toPass({ timeout: 20_000 })

	return confirm
}

// Create a Moyen from the Paramètres > Moyens section, waiting for the dialog.
//
// The last of the residual e2e failures traced back here. Six specs hand-rolled this
// block, and every one of them clicked the trigger and then went straight at the fields:
//
//     await page.getByRole('button', { name: 'Créer un moyen' }).click()
//     await page.getByLabel('Nom').fill(name)                       // unscoped
//     await page.getByRole('dialog').getByRole('button', { name: 'Créer un moyen' }).click()
//
// Nothing waits for the dialog to exist. When the page is busy that submit locator
// resolves to nothing and burns the full 30s timeout — and the failure names the click,
// not the missing dialog, so it reads as "the button is broken". The trigger and the
// dialog's submit share the label "Créer un moyen", which is what makes an unrendered
// dialog look like an unresponsive button rather than a missing element.
//
// Scoping every field to the dialog matters for the same reason: `page.getByLabel('Nom')`
// is page-wide, so before the dialog paints it can match a "Nom" belonging to something
// else entirely.
export async function createAsset(
	page: Page,
	name: string,
	options: { status?: string; team?: string } = {},
): Promise<void> {
	await page.getByRole('button', { name: 'Créer un moyen' }).click()

	const dialog = page.getByRole('dialog')
	await expect(dialog).toBeVisible()

	await dialog.getByLabel('Nom').fill(name)
	// Type defaults to the Operation's first configured AssetType — no
	// free-text field to fill.
	await dialog.getByLabel('Statut').selectOption({ label: options.status ?? 'Actif' })
	if (options.team) await dialog.getByLabel('Équipe').selectOption({ label: options.team })

	await dialog.getByRole('button', { name: 'Créer un moyen' }).click()
	// The dialog closing is the app's own acknowledgement that the create landed; the row
	// appearing then means the list has caught up. Waiting for both leaves the caller on a
	// settled page rather than one mid-mutation.
	await expect(dialog).toBeHidden()
	await expect(page.getByText(name).first()).toBeVisible()
}

// Drags the current user (Operation Admin by construction, no Assignment yet — see
// position-tracking.spec.ts and time-travel-scrub.spec.ts, which both need this) from the
// "Membres non affectés" pool onto `assetName`'s row in the Coordination tab (dnd-kit,
// replaces the old "Moyen affecté" select), then exits edit mode. Fixed to "E2E Test User",
// matching `loginAsNewUser`'s fixed signup name — there is only ever one user in these specs.
// Tab renamed "Équipes" → "Coordination"; edit mode is now entered via the
// labelled "Modifier" button and exited via a distinct "Terminer" button (no longer
// the same toggle).
export async function assignCurrentUserToAsset(page: Page, assetName: string): Promise<void> {
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	await page.getByRole('button', { name: 'Modifier' }).click()

	const poolMemberRow = page.getByTestId('pool-member-row').filter({ hasText: 'E2E Test User' })
	const assetRow = page.getByTestId('asset-row').filter({ hasText: assetName })
	await expect(poolMemberRow).toBeVisible()
	await dragOnto(page, poolMemberRow, assetRow)
	await expect(page.getByTestId('pool-member-row')).toHaveCount(0)

	await page.getByRole('button', { name: 'Terminer', exact: true }).click()
}

// Same non-batched tRPC HTTP protocol apps/api/scripts/simulate-position.ts uses (no
// transformer configured, so the POST body is the raw input, no envelope) — run from
// inside the already-authenticated page so the session cookie is sent automatically,
// standing in for the real App Terrain (not built yet). Derives the API base
// from E2E_API_PORT, matching playwright.config.ts, so the fetch reaches whatever port
// the suite booted the API on (defaults to 3002).
export async function reportPosition(
	page: Page,
	operationId: string,
	position: { lat: number; lon: number; accuracy: number },
): Promise<void> {
	const apiUrl = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`
	const status = await page.evaluate(
		async ([url, opId, pos]) => {
			const response = await fetch(`${url}/trpc/position.report`, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					operationId: opId,
					lat: pos.lat,
					lon: pos.lon,
					accuracy: pos.accuracy,
					capturedAt: new Date().toISOString(),
				}),
			})
			return response.status
		},
		[apiUrl, operationId, position] as const,
	)
	expect(status).toBe(200)
}

// Click the Points d'intérêt panel's "Point" creation trigger, waiting for it to
// become enabled rather than just clicking it.
//
// The last localized cause on this ticket (see the issue's own investigation comments):
// that button is `disabled={!canManage}` (`poi-panel.tsx`) until its Operation membership
// has resolved — normally milliseconds, but this suite's own concurrency (7 workers, each
// mounting the Operation workspace's dozen queries at once) can push it past a plain
// click's 30s action timeout, seven specs hand-rolled the same unguarded click, and the
// failure it produced named the click, not the disabled button actually being waited on —
// reading as "the button is unresponsive" rather than "the membership it needs hasn't
// loaded yet".
//
// `toBeEnabled` with a longer, explicit timeout — rather than a bigger global action
// timeout — keeps that patience scoped to the one interaction that legitimately needs it,
// and makes a genuine failure say what it is actually waiting on.
//
// "Point" now opens a type-choosing menu instead of placing
// directly: pick the first entry, the same "first available type" convention the old
// direct click relied on (`poiTypes[0]`).
export async function clickCreatePoiButton(page: Page): Promise<void> {
	const trigger = page.getByRole('button', { name: 'Point', exact: true })
	await expect(trigger).toBeEnabled({ timeout: 45_000 })
	await trigger.click()
	await page.getByRole('menuitem').first().click()
}

// Org → operation → team → one Moyen placed on the map, plus one POI dragged away
// from the default center so the two markers never overlap. Shared by every
// poi-context-menu*.spec.ts file (poi-context-menu.spec.ts was split once its
// own Alt+right-click/"Conserver ce point" coverage pushed it past its file-size baseline)
// — moved here rather than duplicated, same reasoning as every other helper in this file.
export async function setUpOperationWithAssetAndPoi(page: Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Poi Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Poi Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Poi Team ${crypto.randomUUID()}`
	const assetName = `E2E Poi Asset ${crypto.randomUUID()}`
	// Team/Moyen creation lives in the Paramètres tab's sub-sections (ParametresNav),
	// scoped by its "Paramètres" name; the icon rail (scoped by its unique
	// "Paramètres" tab) carries the operational Coordination tab used for map placement.
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await createAsset(page, assetName)

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	const assetRow = page.locator('[data-testid="asset-row"]').filter({ hasText: assetName })
	await clickRowAction(assetRow, 'Placer sur la carte')
	const assetMarker = assetMarkerNamed(page, assetName)
	await expect(assetMarker).toBeVisible()

	const poiName = `E2E Poi POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(poiMarker).toBeVisible()
	// Drags now require confirmation before they persist.
	await (await dragMarkerAwaitingConfirmation(page, poiMarker, 150, -80)).click()

	await page.getByRole('link', { name: /^Pilotage$/ }).click()

	return { assetName, poiName, assetMarker, poiMarker }
}
