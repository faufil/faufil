import { describe, expect, it } from 'vitest'

import { isPublicIp } from './outgoing-address'

describe('isPublicIp', () => {
	it.each([
		'8.8.8.8',
		'1.1.1.1',
		'93.184.216.34',
		'172.15.0.1',
		'172.32.0.1',
		'2606:4700:4700::1111',
		'::ffff:8.8.8.8',
	])('lets %s through', (ip) => {
		expect(isPublicIp(ip)).toBe(true)
	})

	it.each([
		'127.0.0.1',
		'127.255.255.254',
		'10.0.0.1',
		'192.168.1.20',
		'172.16.0.1',
		'172.31.255.255',
		'169.254.169.254',
		'100.64.0.1',
		'0.0.0.0',
		'224.0.0.1',
		'255.255.255.255',
		'198.18.0.1',
		'::',
		'::1',
		'fe80::1',
		'fc00::1',
		'fd12:3456::1',
		'ff02::1',
		'2001:db8::1',
		'::ffff:127.0.0.1',
		'::ffff:7f00:1',
		'::ffff:192.168.1.1',
		'::ffff:a9fe:a9fe',
		'64:ff9b::7f00:1',
		'2002:7f00:1::',
		'not-an-ip',
	])('refuses %s', (ip) => {
		expect(isPublicIp(ip)).toBe(false)
	})
})
