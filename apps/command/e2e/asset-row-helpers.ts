import type { Locator, Page } from '@playwright/test'

// A Moyen's marker on the map. Its label is truncated, the full name is its `title`.
export function assetMarkerNamed(page: Page, name: string): Locator {
	return page.getByTestId('asset-marker').and(page.getByTitle(name, { exact: true }))
}

// A Moyen row's actions only show while the row is hovered.
export async function clickRowAction(row: Locator, name: string): Promise<void> {
	await row.hover()
	await row.getByRole('button', { name }).click()
}
