// App-generated UUID v7 ids for every Faufil-owned table — the single
// place every table's id gets minted, never a DB-side default. Time-ordered, so
// offline-first writes (e.g. Field App position logging) get a stable id before
// ever reaching Postgres.

import { uuidv7 } from 'uuidv7'

export function generateId(): string {
	return uuidv7()
}
