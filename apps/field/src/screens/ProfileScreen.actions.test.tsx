import { Text, TouchableOpacity } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import {
	mockDoSignOut,
	mockOnLeaveOperation,
	mockOnPauseNow,
	mockOnResume,
	mockOnSendNow,
	mockOutboxSubmit,
	mockState,
	openRow,
	renderProfileScreen,
} from './ProfileScreen.test-harness'

// "Sortir de l’Opération" has a confirmation sheet: the row
// itself only names the consequence and opens the sheet, it no longer calls
// onLeaveOperation directly.
describe('ProfileScreen leave operation', () => {
	it('renders a "Sortir de l\'opération" row naming the action, with its consequence in a subtitle', async () => {
		const renderer = await renderProfileScreen()
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Sortir de l’Opération')
		expect(values).toContain('Votre Moyen passe Indisponible et le suivi de position s’arrête.')
	})

	it('does not call onLeaveOperation on the first press — it opens a confirmation sheet instead', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Sortir de l’Opération')

		expect(mockOnLeaveOperation).not.toHaveBeenCalled()
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain(
			'Vous restez à bord de votre Moyen, qui passe Indisponible, et le suivi de position s’arrête. Vous retrouvez la liste des Opérations et pourrez y revenir.',
		)
	})

	it('calls onLeaveOperation once the confirmation sheet is confirmed', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Sortir de l’Opération')

		// Both the row and the sheet's own confirm button share this accessibilityLabel;
		// the sheet mounts after it (and only once open), so it's the last match — same
		// idiom as the sign-out confirmation below.
		const touchables = renderer.root
			.findAllByType(TouchableOpacity)
			.filter((node) => node.props.accessibilityLabel === 'Sortir de l’Opération')
		const confirmButton = touchables[touchables.length - 1]

		await act(async () => {
			await confirmButton?.props.onPress()
		})

		expect(mockOnLeaveOperation).toHaveBeenCalledTimes(1)
	})
})

// "Mettre le suivi en pause"/"Reprendre le suivi"
// share one slot in the Session card so a tester looking to stop or resume tracking
// finds the option here as well as inside the "Moi" tab's status drawer.
describe('ProfileScreen pause/resume exit door', () => {
	function findPauseButton(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) =>
				node
					.findAllByType(Text)
					.some((textNode) => textNode.props.children === 'Mettre le suivi en pause'),
			)
	}

	function findResumeButton(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) =>
				node
					.findAllByType(Text)
					.some((textNode) => textNode.props.children === 'Reprendre le suivi'),
			)
	}

	it('renders "Mettre le suivi en pause" with its consequence in a subtitle when a Moyen is held and not already paused', async () => {
		const renderer = await renderProfileScreen()
		expect(findPauseButton(renderer)).toBeDefined()
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Coupe le GPS ; le Moyen devient indisponible.')
	})

	it('calls onPauseNow when pressed, without any confirmation', async () => {
		const renderer = await renderProfileScreen()

		await act(async () => {
			findPauseButton(renderer)?.props.onPress()
		})

		expect(mockOnPauseNow).toHaveBeenCalledTimes(1)
	})

	it('shows "Reprendre le suivi" instead once the Moyen is already paused', async () => {
		mockState.isPaused = true
		const renderer = await renderProfileScreen()
		expect(findPauseButton(renderer)).toBeUndefined()
		expect(findResumeButton(renderer)).toBeDefined()
	})

	it('calls onResume when "Reprendre le suivi" is pressed, without any confirmation', async () => {
		mockState.isPaused = true
		const renderer = await renderProfileScreen()

		await act(async () => {
			findResumeButton(renderer)?.props.onPress()
		})

		expect(mockOnResume).toHaveBeenCalledTimes(1)
	})

	it('hides the pause button when the caller holds no Moyen at all', async () => {
		mockState.hasAssignment = false
		const renderer = await renderProfileScreen()
		expect(findPauseButton(renderer)).toBeUndefined()
	})
})

// "Se déconnecter" used to fire useSignOut() straight from the button press,
// with no confirmation, despite wiping every not-yet-sent local write.
describe('ProfileScreen sign out confirmation', () => {
	function findSignOutButton(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) =>
				node.findAllByType(Text).some((textNode) => textNode.props.children === 'Se déconnecter'),
			)
	}

	it('does not sign out on the first press — it opens a confirmation sheet instead', async () => {
		const renderer = await renderProfileScreen()

		await act(async () => {
			findSignOutButton(renderer)?.props.onPress()
		})

		expect(mockDoSignOut).not.toHaveBeenCalled()
		const texts = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(texts).toContain('Se déconnecter ?')
	})

	it('signs out only once the confirmation sheet is confirmed', async () => {
		const renderer = await renderProfileScreen()

		await act(async () => {
			findSignOutButton(renderer)?.props.onPress()
		})
		// Both the standing screen button and the sheet's submit button carry this
		// same accessibilityLabel; the sheet mounts after it (and only once open),
		// so it's the last match. Scoped to the TouchableOpacity type itself (not
		// findAllByProps) — RN forwards accessibilityLabel down to the underlying
		// host view too, which would otherwise duplicate each match.
		const touchables = renderer.root
			.findAllByType(TouchableOpacity)
			.filter((node) => node.props.accessibilityLabel === 'Se déconnecter')
		const confirmButton = touchables[touchables.length - 1]

		await act(async () => {
			await confirmButton?.props.onPress()
		})

		expect(mockDoSignOut).toHaveBeenCalledTimes(1)
	})
})

// The single "Transmission de position" row and its detail sheet, replacing
// the "Moi" tab's own always-on "Votre téléphone" card as this screen's home for the
// same facts (last send, battery, now also GPS accuracy) plus "Envoyer ma position
// maintenant" and its resume-then-send confirmation.
describe('ProfileScreen transmission section', () => {
	it('shows "Position transmise" once something has been sent while not paused', async () => {
		mockState.lastReportedAt = new Date('2026-08-30T10:00:00Z')
		const renderer = await renderProfileScreen()
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Position transmise')
	})

	it('shows "Position non transmise" while paused', async () => {
		mockState.isPaused = true
		const renderer = await renderProfileScreen()
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Position non transmise')
	})

	it('opens the detail sheet showing frequency, last send, GPS accuracy and battery', async () => {
		mockState.lastReportedAt = new Date('2026-08-30T10:00:00Z')
		mockState.lastReading = {
			lat: 45,
			lon: 5,
			accuracy: 12.4,
			heading: null,
			speed: null,
			batteryLevel: 73,
			capturedAt: new Date('2026-08-30T10:00:00Z'),
		}
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Position transmise')

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Fréquence')
		expect(values).toContain('12 m')
		expect(values).toContain('73%')
	})

	it('sends immediately when not paused', async () => {
		mockState.lastReportedAt = new Date('2026-08-30T10:00:00Z')
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Position transmise')

		const sendButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === 'Envoyer ma position maintenant')

		await act(async () => {
			sendButton?.props.onPress()
		})

		expect(mockOnSendNow).toHaveBeenCalledTimes(1)
	})

	it('asks to resume before sending while paused, then sends once resumed', async () => {
		mockState.isPaused = true
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Position non transmise')

		const sendButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === 'Envoyer ma position maintenant')
		await act(async () => {
			sendButton?.props.onPress()
		})
		expect(mockOnSendNow).not.toHaveBeenCalled()

		const confirmButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === 'Reprendre et envoyer')

		await act(async () => {
			await confirmButton?.props.onPress()
		})

		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'asset-set-status', statusId: 'status-available' }),
		)
		expect(mockOnSendNow).toHaveBeenCalledTimes(1)
	})

	// Nothing to send without location permission: disabled with an
	// explanation, rather than a control that tries and silently fails.
	it('disables "Envoyer ma position maintenant" with an explanation when location is denied', async () => {
		mockState.lastReportedAt = new Date('2026-08-30T10:00:00Z')
		mockState.locationPermissionDenied = true
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Position transmise')

		const sendButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === 'Envoyer ma position maintenant')
		expect(sendButton?.props.accessibilityState).toEqual({ disabled: true })

		await act(async () => {
			sendButton?.props.onPress()
		})
		expect(mockOnSendNow).not.toHaveBeenCalled()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain(
			'La localisation est refusée : activez-la dans les réglages pour envoyer votre position.',
		)
	})
})

// "Aide et maintenance": Signaler un problème and Compte et données each
// move from an always-visible block into their own sheet.
describe('ProfileScreen help and maintenance', () => {
	it('opens the feedback form in a sheet', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Signaler un problème')

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Retour')
	})

	it('opens "Compte et données" showing both danger-zone entry points', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Compte et données')

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Effacer les données locales')
		expect(values).toContain('Supprimer mon compte')
	})

	// This row now closes "Compte et données" first and only opens the target
	// sheet once that `BottomSheet` has actually dismissed (never in the same tick — see
	// AccountAndDataSheet.test.tsx), so the target's content isn't there until that close
	// has run its course.
	it('opens the wipe-local-data sheet from "Compte et données"', async () => {
		jest.useFakeTimers()
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Compte et données')
		await openRow(renderer, 'Effacer les données locales')

		act(() => {
			jest.advanceTimersByTime(500)
		})

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Votre session sur cet appareil est fermée.')
		jest.useRealTimers()
	})

	it('opens the delete-account sheet from "Compte et données"', async () => {
		jest.useFakeTimers()
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Compte et données')
		await openRow(renderer, 'Supprimer mon compte')

		act(() => {
			jest.advanceTimersByTime(500)
		})

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Supprimer mon compte')
		expect(values).toContain('Saisissez SUPPRIMER pour confirmer.')
		jest.useRealTimers()
	})
})

// A discreet, centered app-version footer.
describe('ProfileScreen footer', () => {
	it('shows the app version', async () => {
		const renderer = await renderProfileScreen()
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('1.2.3 (42)')
	})
})
