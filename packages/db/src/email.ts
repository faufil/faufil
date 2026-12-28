// Generic SMTP email delivery — self-hosted, no transactional-email
// provider SDK. Each deployment points this at whatever mail relay it already
// has via environment variables; `docker-compose.yml`'s `maildev` service is
// the default target for local dev/CI.

import { serverConfig } from '@faufil/domain'
import nodemailer from 'nodemailer'

const smtp = serverConfig().smtp
const transporter = nodemailer.createTransport({
	host: smtp.host,
	port: smtp.port,
	secure: smtp.secure,
	auth: smtp.auth,
})

export async function sendEmail({
	to,
	subject,
	html,
}: {
	to: string
	subject: string
	html: string
}): Promise<void> {
	// RFC 2606: `.invalid` is never delivered. Agents, public-link service accounts and
	// Personnages carry such an address: nothing is sent, not even an attempt.
	if (to.toLowerCase().endsWith('.invalid')) return
	await transporter.sendMail({
		from: smtp.from,
		to,
		subject,
		html,
	})
}
