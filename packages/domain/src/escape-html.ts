// Text placed inside an e-mail's HTML body or in a double-quoted attribute.
// Every e-mail writes its attributes with double quotes, so `'` stays as typed:
// French copy keeps its apostrophes.
export function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
}
