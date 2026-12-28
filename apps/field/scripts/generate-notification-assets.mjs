#!/usr/bin/env node
// The badges and sounds of the notification families, generated here so
// they can be read and changed (no sound found online). Run with:
//   node apps/field/scripts/generate-notification-assets.mjs
// Needs `rsvg-convert` (librsvg) for the badges, like generate-marker-icon-sprites.mjs.
//
// Badges: colours and icons of the approved mockup (docs/design-refs/2622-notifications-telephone),
// icons from Lucide (ISC, apps/field/src/assets/map-icons/LICENSE-lucide.txt). The Message badge
// with initials is drawn by the app itself (NavisNotificationModule.kt), with the same colours.
//
// Sounds: 16 kHz mono 16-bit WAV, synthesised from sine waves. The SOS file lasts 30 s and does
// not loop: Android stops it when the notification is dismissed.
//
// The same badges and sounds go into the iPhone's app bundle (ios/NavisField/Notifications,
// listed in the Xcode project). iOS plays the default sound for a file of 30 s or more, so its
// SOS stops at the last whole burst before 29.5 s.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const FIELD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const RES = path.join(FIELD, 'android/app/src/main/res')
const IOS = path.join(FIELD, 'ios/NavisField/Notifications')

const ICONS = {
	siren:
		'<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
	messageWarning:
		'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v3"/><path d="M12 13h.01"/>',
	message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
	clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
	pin: '<path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
	info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
	wifiOff:
		'<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
}

// Name (res/drawable-nodpi/<name>.png, read by notification-badge.ts) → background, stroke, icon.
const BADGES = {
	notification_badge_sos: ['#c50516', '#ffffff', ICONS.siren],
	notification_badge_urgent: ['#f4a437', '#3d1c00', ICONS.messageWarning],
	notification_badge_urgent_clock: ['#f4a437', '#3d1c00', ICONS.clock],
	notification_badge_message: ['#93b4ff', '#12275e', ICONS.message],
	notification_badge_destination: ['#9cc985', '#174400', ICONS.pin],
	notification_badge_information: ['#45403c', '#f8f4f1', ICONS.info],
}

// The tracking notification without network (capture 04). Android only: the iPhone
// shows no tracking notification of this kind.
const ANDROID_BADGES = {
	notification_badge_offline: ['#f4a437', '#3d1c00', ICONS.wifiOff],
}

const BADGE_PX = 192 // 64 dp at xxxhdpi is 256: Android scales it, nodpi keeps one file.

function badgeSvg([background, stroke, icon]) {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${BADGE_PX}" height="${BADGE_PX}" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="${background}"/><g transform="translate(12 12)" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</g></svg>`
}

function writeBadges() {
	const dirs = [path.join(RES, 'drawable-nodpi'), IOS]
	for (const dir of dirs) mkdirSync(dir, { recursive: true })
	for (const [name, spec] of Object.entries(BADGES)) {
		const png = execFileSync('rsvg-convert', ['--format', 'png'], { input: badgeSvg(spec) })
		for (const dir of dirs) writeFileSync(path.join(dir, `${name}.png`), png)
	}
	for (const [name, spec] of Object.entries(ANDROID_BADGES)) {
		const png = execFileSync('rsvg-convert', ['--format', 'png'], { input: badgeSvg(spec) })
		writeFileSync(path.join(dirs[0], `${name}.png`), png)
	}
}

const RATE = 16_000

// A tone with a short attack and an exponential decay, plus a little of its octave.
function tone(frequency, seconds, { decay = 6, gain = 0.8, attack = 0.005 } = {}) {
	const samples = new Float32Array(Math.round(seconds * RATE))
	for (let i = 0; i < samples.length; i++) {
		const t = i / RATE
		const envelope = Math.min(1, t / attack) * Math.exp(-decay * t)
		const wave = Math.sin(2 * Math.PI * frequency * t) + 0.3 * Math.sin(4 * Math.PI * frequency * t)
		samples[i] = (gain * envelope * wave) / 1.3
	}
	return samples
}

const silence = (seconds) => new Float32Array(Math.round(seconds * RATE))

function concat(parts) {
	const out = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0))
	let offset = 0
	for (const part of parts) {
		out.set(part, offset)
		offset += part.length
	}
	return out
}

// SOS: a two-tone alarm, four quick beeps then a pause, repeated for exactly 30 s, or (`wholeBursts`)
// for as many whole bursts as fit in `seconds`.
function sosAlarm(seconds = 30, wholeBursts = false) {
	const beep = (frequency) => tone(frequency, 0.16, { decay: 1.5, gain: 0.95, attack: 0.01 })
	const burst = concat([
		beep(1050),
		silence(0.04),
		beep(800),
		silence(0.04),
		beep(1050),
		silence(0.04),
		beep(800),
		silence(0.36),
	])
	const total = wholeBursts
		? Math.floor((seconds * RATE) / burst.length) * burst.length
		: seconds * RATE
	const out = new Float32Array(total)
	for (let offset = 0; offset < total; offset += burst.length) {
		out.set(burst.subarray(0, Math.min(burst.length, total - offset)), offset)
	}
	return out
}

const SOUNDS = {
	faufil_sos: sosAlarm(),
	// Urgent: three strokes.
	faufil_urgent: concat([
		tone(1400, 0.14, { decay: 12 }),
		silence(0.1),
		tone(1400, 0.14, { decay: 12 }),
		silence(0.1),
		tone(1400, 0.3, { decay: 10 }),
	]),
	// Message: one short sound.
	faufil_message: tone(1046.5, 0.35, { decay: 10, gain: 0.7 }),
	// Destination: two notes, rising.
	faufil_destination: concat([
		tone(659.25, 0.2, { decay: 8, gain: 0.7 }),
		tone(880, 0.4, { decay: 7, gain: 0.7 }),
	]),
	// The passage to the next point of a Tournée: one short low note, discreet.
	faufil_next_point: tone(392, 0.25, { decay: 12, gain: 0.5 }),
}

function wav(samples) {
	const data = Buffer.alloc(samples.length * 2)
	for (let i = 0; i < samples.length; i++) {
		data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32_767), i * 2)
	}
	const header = Buffer.alloc(44)
	header.write('RIFF', 0)
	header.writeUInt32LE(36 + data.length, 4)
	header.write('WAVEfmt ', 8)
	header.writeUInt32LE(16, 16) // PCM chunk size
	header.writeUInt16LE(1, 20) // PCM
	header.writeUInt16LE(1, 22) // mono
	header.writeUInt32LE(RATE, 24)
	header.writeUInt32LE(RATE * 2, 28)
	header.writeUInt16LE(2, 32)
	header.writeUInt16LE(16, 34)
	header.write('data', 36)
	header.writeUInt32LE(data.length, 40)
	return Buffer.concat([header, data])
}

const IOS_SOUNDS = { ...SOUNDS, faufil_sos: sosAlarm(29.5, true) }

function writeSounds() {
	for (const [dir, sounds] of [
		[path.join(RES, 'raw'), SOUNDS],
		[IOS, IOS_SOUNDS],
	]) {
		mkdirSync(dir, { recursive: true })
		for (const [name, samples] of Object.entries(sounds)) {
			writeFileSync(path.join(dir, `${name}.wav`), wav(samples))
		}
	}
}

writeBadges()
writeSounds()
