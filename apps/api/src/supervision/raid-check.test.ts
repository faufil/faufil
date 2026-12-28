import { describe, expect, it, vi } from 'vitest'

import { checkRaid, readMdstat } from './raid-check'

const HEALTHY = `Personalities : [raid1] [linear] [multipath] [raid0] [raid6] [raid5] [raid4] [raid10]
md2 : active raid1 sdb3[1] sda3[0]
      487731200 blocks super 1.2 [2/2] [UU]
      bitmap: 2/4 pages [8KB], 65536KB chunk

md1 : active raid1 sdb2[1] sda2[0]
      523264 blocks super 1.2 [2/2] [UU]

unused devices: <none>
`

const MISSING_DISK = `Personalities : [raid1]
md2 : active raid1 sda3[0]
      487731200 blocks super 1.2 [2/1] [U_]

unused devices: <none>
`

const FAILED_DISK = `Personalities : [raid1]
md2 : active raid1 sdb3[1](F) sda3[0]
      487731200 blocks super 1.2 [2/2] [UU]

unused devices: <none>
`

const INACTIVE = `Personalities : [raid1]
md2 : inactive sdb3[1](S) sda3[0](S)
      975462400 blocks super 1.2

unused devices: <none>
`

const RECOVERY = `Personalities : [raid1]
md2 : active raid1 sdc3[2] sda3[0]
      487731200 blocks super 1.2 [2/1] [U_]
      [=>...................]  recovery =  8.1% (39506944/487731200) finish=37.2min speed=200704K/sec
      bitmap: 4/4 pages [16KB], 65536KB chunk

unused devices: <none>
`

// A periodic check (Debian's checkarray, first Sunday of the month) reads both
// disks while the mirror stays complete.
const PERIODIC_CHECK = `Personalities : [raid1]
md2 : active raid1 sdb3[1] sda3[0]
      487731200 blocks super 1.2 [2/2] [UU]
      [====>................]  check = 21.4% (104427520/487731200) finish=31.5min speed=202640K/sec

unused devices: <none>
`

const NO_ARRAY = `Personalities :
unused devices: <none>
`

const ONE_OF_TWO_DEGRADED = `Personalities : [raid1]
md2 : active raid1 sda3[0]
      487731200 blocks super 1.2 [2/1] [U_]

md1 : active raid1 sdb2[1] sda2[0]
      523264 blocks super 1.2 [2/2] [UU]

unused devices: <none>
`

describe('checkRaid', () => {
	it('is ok when every mirror is complete', () => {
		expect(checkRaid({ mdstat: HEALTHY })).toEqual({
			status: 'ok',
			message: 'raid: 2 array(s) healthy',
		})
	})

	it('alerts on a missing disk', () => {
		expect(checkRaid({ mdstat: MISSING_DISK }).status).toBe('alert')
	})

	it('alerts on a disk marked (F)', () => {
		expect(checkRaid({ mdstat: FAILED_DISK }).status).toBe('alert')
	})

	it('alerts on an inactive mirror', () => {
		expect(checkRaid({ mdstat: INACTIVE }).status).toBe('alert')
	})

	it('alerts while a rebuild is running, the mirror is not complete yet', () => {
		const result = checkRaid({ mdstat: RECOVERY })
		expect(result.status).toBe('alert')
		expect(result.message).toContain('recovery')
	})

	it('stays ok during a periodic check of complete mirrors', () => {
		expect(checkRaid({ mdstat: PERIODIC_CHECK })).toEqual({
			status: 'ok',
			message: 'raid: 1 array(s) healthy',
		})
	})

	it('alerts when the file is missing or unreadable', () => {
		expect(checkRaid({ mdstat: null }).status).toBe('alert')
	})

	it('alerts when the file lists no mirror', () => {
		expect(checkRaid({ mdstat: NO_ARRAY }).status).toBe('alert')
	})

	it('alerts when only one of two mirrors is degraded, and names it for the Job log', () => {
		const result = checkRaid({ mdstat: ONE_OF_TWO_DEGRADED })
		expect(result.status).toBe('alert')
		expect(result.message).toContain('md2')
		expect(result.message).not.toContain('md1')
	})

	it('never names an array or a disk in the ok message, the one that reaches the push URL', () => {
		const { message } = checkRaid({ mdstat: HEALTHY })
		expect(message).not.toMatch(/md\d|sd[a-z]/)
	})
})

describe('readMdstat', () => {
	it('returns the file text', () => {
		const readImpl = vi.fn().mockReturnValue(HEALTHY)
		expect(readMdstat(readImpl as never)).toBe(HEALTHY)
		expect(readImpl).toHaveBeenCalledWith('/proc/mdstat', 'utf-8')
	})

	it('returns null when the file cannot be read', () => {
		const readImpl = vi.fn().mockImplementation(() => {
			throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
		})
		expect(readMdstat(readImpl as never)).toBeNull()
	})
})
