import type { Config } from 'drizzle-kit'

// Exception: drizzle-kit loads this file standalone (outside the app), so it reads the
// one variable directly; the name and default match `DATABASE_URL` in @faufil/domain's server-config.
export default {
	schema: './src/schema.ts',
	out: './migrations',
	dialect: 'postgresql',
	dbCredentials: {
		url: process.env.DATABASE_URL ?? 'postgres://navis:navis@localhost:5432/navis',
	},
} satisfies Config
