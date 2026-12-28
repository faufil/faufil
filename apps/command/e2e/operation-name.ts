import { type Page, expect } from '@playwright/test'

// A page with its own h1 (Paramètres) shows the Operation's name in the breadcrumb.
export async function expectOperationNameInBreadcrumb(page: Page, name: string) {
	const breadcrumb = page.getByRole('navigation', { name: "Fil d'Ariane" })
	await expect(breadcrumb.getByText(name, { exact: true })).toBeVisible()
}
