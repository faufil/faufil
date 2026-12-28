import type { Feedback } from '@faufil/domain'
import { describe, expect, it, vi } from 'vitest'

import {
	EmailOperatorNotifier,
	WebhookOperatorNotifier,
	formatFeedbackText,
	noopOperatorNotifier,
	resolveOperatorNotifier,
} from './feedback-notify'

function sampleFeedback(overrides: Partial<Feedback> = {}): Feedback {
	return {
		id: '018f0000-0000-7000-8000-000000000001',
		kind: 'bug',
		body: 'The map flickers when I pan quickly.',
		status: 'new',
		githubIssueNumber: null,
		app: 'field',
		platform: 'android',
		trackerKind: 'user',
		appVersion: 'abc1234',
		osVersion: '14',
		deviceModel: 'Pixel 9a',
		deviceId: 'android-id-abc',
		userAgent: null,
		route: '/map',
		locale: 'fr',
		submitterUserId: 'user-1',
		submitterLabel: 'Tester One',
		operationId: 'op-1',
		operationLabel: 'Exercice Alpha',
		organizationId: 'org-1',
		organizationLabel: 'Pompiers du Plateau',
		diagnosticLog: null,
		createdAt: new Date('2026-08-06T10:00:00.000Z'),
		...overrides,
	}
}

describe('formatFeedbackText', () => {
	it('carries the body and every Tier-1 context field so the operator needs no screen', () => {
		const text = formatFeedbackText(sampleFeedback())
		expect(text).toContain('The map flickers when I pan quickly.')
		expect(text).toContain('Tester One')
		expect(text).toContain('field (android)')
		expect(text).toContain('abc1234')
		// The structured device fields ride separately, not merged into one os/device line.
		expect(text).toContain('tracker: user')
		expect(text).toContain('os: android')
		expect(text).toContain('os version: 14')
		expect(text).toContain('device model: Pixel 9a')
		expect(text).toContain('device id: android-id-abc')
		expect(text).toContain('/map')
		expect(text).toContain('Exercice Alpha')
		expect(text).toContain('Pompiers du Plateau')
	})

	it('appends the diagnostic log only when present', () => {
		expect(formatFeedbackText(sampleFeedback({ diagnosticLog: null }))).not.toContain(
			'diagnostic log',
		)
		const withLog = formatFeedbackText(sampleFeedback({ diagnosticLog: '[10:00] ERROR: boom' }))
		expect(withLog).toContain('diagnostic log')
		expect(withLog).toContain('[10:00] ERROR: boom')
	})
})

describe('EmailOperatorNotifier', () => {
	it('sends to the configured address with the body in the html', async () => {
		const send = vi.fn(async (_args: { to: string; subject: string; html: string }) => {})
		await new EmailOperatorNotifier('ops@navis.test', send).notify(sampleFeedback())
		expect(send).toHaveBeenCalledTimes(1)
		const call = send.mock.calls[0]?.[0]
		expect(call?.to).toBe('ops@navis.test')
		expect(call?.subject).toContain('bug')
		expect(call?.html).toContain('The map flickers when I pan quickly.')
	})

	it('escapes html so a diagnostic log cannot inject markup', async () => {
		const send = vi.fn(async (_args: { to: string; subject: string; html: string }) => {})
		await new EmailOperatorNotifier('ops@navis.test', send).notify(
			sampleFeedback({ diagnosticLog: '<script>alert(1)</script>' }),
		)
		const html = send.mock.calls[0]?.[0]?.html ?? ''
		expect(html).not.toContain('<script>')
		expect(html).toContain('&lt;script&gt;')
	})
})

describe('WebhookOperatorNotifier', () => {
	it('posts content+text so one URL works for Discord or Slack', async () => {
		const fetchImpl = vi.fn(
			async (_url: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
				new Response(null, { status: 204 }),
		)
		await new WebhookOperatorNotifier('https://hook.test/x', fetchImpl).notify(sampleFeedback())
		expect(fetchImpl).toHaveBeenCalledTimes(1)
		const [url, init] = fetchImpl.mock.calls[0] ?? []
		expect(url).toBe('https://hook.test/x')
		const payload = JSON.parse(String(init?.body))
		expect(payload.content).toContain('The map flickers when I pan quickly.')
		expect(payload.text).toBe(payload.content)
	})

	it('throws when the webhook rejects', async () => {
		const fetchImpl = vi.fn(
			async (_url: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
				new Response('nope', { status: 500 }),
		)
		await expect(
			new WebhookOperatorNotifier('https://hook.test/x', fetchImpl).notify(sampleFeedback()),
		).rejects.toThrow(/webhook failed: 500/)
	})
})

describe('resolveOperatorNotifier', () => {
	it('prefers the webhook when both are configured (webhook is the override)', () => {
		const notifier = resolveOperatorNotifier({
			FEEDBACK_WEBHOOK_URL: 'https://hook.test/x',
			FEEDBACK_NOTIFY_EMAIL: 'ops@navis.test',
		} as NodeJS.ProcessEnv)
		expect(notifier).toBeInstanceOf(WebhookOperatorNotifier)
	})

	it('falls back to email when only the email is set', () => {
		const notifier = resolveOperatorNotifier({
			FEEDBACK_NOTIFY_EMAIL: 'ops@navis.test',
		} as NodeJS.ProcessEnv)
		expect(notifier).toBeInstanceOf(EmailOperatorNotifier)
	})

	it('is the no-op notifier when neither is set, and never throws', async () => {
		const notifier = resolveOperatorNotifier({} as NodeJS.ProcessEnv)
		expect(notifier).toBe(noopOperatorNotifier)
		await expect(notifier.notify(sampleFeedback())).resolves.toBeUndefined()
	})
})
