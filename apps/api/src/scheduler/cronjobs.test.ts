// Each k3s CronJob has its twin in the self-hosted scheduler's JOBS, at the same UTC time,
// and scripts/deploy.sh applies it.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { JOBS, type ScheduledJob, isDue } from './scheduler'

// `*/5` → every fifth minute, `*` → every value, `30` → that one value.
function cronField(field: string, size: number): number[] | undefined {
	if (field === '*') return undefined
	const step = field.match(/^\*\/(\d+)$/)
	if (step) return Array.from({ length: size / Number(step[1]) }, (_, i) => i * Number(step[1]))
	return field.split(',').map(Number)
}

describe('JOBS and the k3s CronJobs', () => {
	const k8sDir = join(__dirname, '../../../../infra/k8s')
	// pg-backup needs pg_dump and restic: it runs in its own container (deploy/backup).
	const cronJobs = readdirSync(k8sDir)
		.filter((file) => file.endsWith('-cronjob.yaml') && file !== 'backup-cronjob.yaml')
		.map((file) => {
			const yaml = readFileSync(join(k8sDir, file), 'utf8')
			const name = yaml.match(/^ {2}name: (\S+)$/m)?.[1]
			const schedule = yaml.match(/^ {2}schedule: "([^"]+)"/m)?.[1]
			return { file, name, schedule }
		})

	it('fires the contact-data purge at 04:30 UTC', () => {
		const job = JOBS.find((j) => j.name === 'purge-expired-contact-data') as ScheduledJob
		expect(isDue(job, Date.parse('2026-12-20T04:30:00Z'))).toBe(true)
	})

	it('runs every CronJob on the self-hosted scheduler, at the same UTC time', () => {
		expect(cronJobs.map((c) => c.name).sort()).toEqual(JOBS.map((j) => j.name).sort())
		for (const { name, schedule } of cronJobs) {
			const job = JOBS.find((j) => j.name === name) as ScheduledJob
			const [minute = '', hour = ''] = (schedule ?? '').split(' ')
			expect({ name, minutes: [...job.minutes], hours: job.hours && [...job.hours] }).toEqual({
				name,
				minutes: cronField(minute, 60),
				hours: cronField(hour, 24),
			})
		}
	})

	it('has scripts/deploy.sh apply every CronJob', () => {
		const deploy = readFileSync(join(__dirname, '../../../../scripts/deploy.sh'), 'utf8')
		for (const { file } of cronJobs) expect(deploy).toContain(`infra/k8s/${file}`)
	})
})
