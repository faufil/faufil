import { expect, test } from '@playwright/test'

test('unauthenticated visit to / redirects to /login', async ({ page }) => {
	await page.goto('/')

	await expect(page).toHaveURL(/\/login(\?|$)/)
	await expect(page.getByRole('heading', { name: 'Faufil Coordination' })).toBeVisible()
	await expect(page.getByLabel('Email')).toBeVisible()
})
