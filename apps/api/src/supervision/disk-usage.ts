// `navis-disk`. `df` on the PVC `postgres`, mounted read-only into this
// CronJob's pod. `local-path` (k3s's default provisioner) is just a directory
// on the node — no quota of its own — so a `statfs` here reports the real node
// filesystem (measured at 467 Go), which is the actual thing at risk on a
// mononode cluster: a full disk stops everything running on it, backups included.
//
// Uses Node's built-in `statfsSync` rather than shelling out to `df` — one less process,
// and the numbers are exactly `df`'s own source (both read `statvfs(2)`).

import { statfsSync } from 'node:fs'

export interface DiskUsageStats {
	usedBytes: number
	totalBytes: number
}

export function readDiskUsage(
	path: string,
	statfsImpl: typeof statfsSync = statfsSync,
): DiskUsageStats {
	const stats = statfsImpl(path)
	const totalBytes = stats.blocks * stats.bsize
	// `bfree` (free including blocks reserved for root), not `bavail` (free for an
	// unprivileged user only) — this mirrors `df`'s own total/free pair rather than its
	// stricter "available" column, which is the right read for "will the volume fill up",
	// not "can this particular process still write to it".
	const freeBytes = stats.bfree * stats.bsize
	return { usedBytes: totalBytes - freeBytes, totalBytes }
}
