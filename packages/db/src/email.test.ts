import nodemailer from 'nodemailer'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('nodemailer', () => ({
	default: {
		createTransport: vi.fn(),
	},
}))

describe('sendEmail', () => {
	beforeEach(() => {
		vi.resetModules()
	})

	it('sends via the configured SMTP transport with to/subject/html', async () => {
		const sendMail = vi.fn().mockResolvedValue(undefined)
		vi.mocked(nodemailer.createTransport).mockReturnValue({ sendMail } as never)

		const { sendEmail } = await import('./email')
		await sendEmail({ to: 'alice@example.test', subject: 'Subject', html: '<p>Body</p>' })

		expect(sendMail).toHaveBeenCalledWith(
			expect.objectContaining({
				to: 'alice@example.test',
				subject: 'Subject',
				html: '<p>Body</p>',
			}),
		)
	})

	it('sends nothing to a reserved .invalid address (Agents, Personnages)', async () => {
		const sendMail = vi.fn().mockResolvedValue(undefined)
		vi.mocked(nodemailer.createTransport).mockReturnValue({ sendMail } as never)

		const { sendEmail } = await import('./email')
		await sendEmail({ to: 'character-1@training.faufil.INVALID', subject: 'S', html: '<p></p>' })

		expect(sendMail).not.toHaveBeenCalled()
	})
})
