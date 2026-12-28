import { redirect } from '@tanstack/react-router'

import { retryTransient } from '@/lib/retry-transient'
import { trpcClient } from '@/lib/trpc'

const readStatus = () => retryTransient(() => trpcClient.setup.status.query())

// A fresh self-hosted instance has no account to log in with.
export async function redirectFromLoginToSetup(): Promise<void> {
	// An unreadable status must never keep anyone off the login screen.
	const status = await readStatus().catch(() => null)
	if (status?.available) {
		throw redirect({ to: '/setup' })
	}
}

// Closed as soon as an account exists, and always on cloud.
export async function redirectFromSetupToLogin(): Promise<void> {
	const status = await readStatus()
	if (!status.available) {
		throw redirect({ to: '/login' })
	}
}
