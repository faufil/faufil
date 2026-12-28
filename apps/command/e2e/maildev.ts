import { expect } from '@playwright/test'

// maildev's REST API (docker-compose.yml's `maildev` service), used instead of mocking
// e-mail delivery, matching this suite's "boot a real server, no mocking" convention.
const MAILDEV_URL = process.env.MAILDEV_URL ?? 'http://localhost:1080'

// The HTML of the last e-mail sent to `email`, or undefined when none arrived yet.
export async function lastEmailHtmlFor(email: string): Promise<string | undefined> {
	const response = await fetch(`${MAILDEV_URL}/api/email`)
	const emails: Array<{ to: Array<{ address: string }>; html: string }> = await response.json()
	return emails.filter((mail) => mail.to.some((recipient) => recipient.address === email)).at(-1)
		?.html
}

// Escapes the links in the e-mail HTML: `href` holds `&amp;` where the URL has `&`.
// A browser decodes it on a click; a test reading the raw HTML has to do the same.
async function linkInLastEmailFor(email: string): Promise<string | undefined> {
	const html = await lastEmailHtmlFor(email)
	return html?.match(/https?:\/\/[^\s"<]+/)?.[0].replaceAll('&amp;', '&')
}

// The link of the last e-mail to `email`, which must already be there.
export async function lastEmailLinkFor(email: string): Promise<string> {
	const link = await linkInLastEmailFor(email)
	if (!link) throw new Error(`no link found in an e-mail to ${email}`)
	return link
}

// The same, waiting for the e-mail: it lands shortly after the page confirms the sending.
export async function waitForEmailLinkFor(email: string): Promise<string> {
	await expect.poll(() => linkInLastEmailFor(email)).toBeDefined()
	return lastEmailLinkFor(email)
}
