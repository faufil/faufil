import type { DeviceChannel } from '@faufil/domain'

// One push registration, from the channel list to a registered address, for as long as the
// hook stays mounted. It runs one step at a time and retries the step that failed (channels,
// token or `device.register`) on the schedule of push-retry.ts, until registration succeeds.
import { type DiagnosticLogLevel, logDiagnosticEvent } from '../diagnostic-log'
import {
	clearPushRegistration,
	loadPushRegistration,
	persistPushRegistration,
} from './device-address'
import { setPushDiagnosticsState } from './push-diagnostics'
import { handlePushMessage } from './push-message'
import type { StartPushDeps } from './push-notifications'
import type { PushProvider, PushProviderHandlers } from './push-provider'
import {
	type RetrySchedule,
	type RetryTimers,
	createRetrySchedule,
	systemTimers,
} from './push-retry'
import { selectProvider } from './select-provider'

// The step to run on the next attempt; `done` once registered, or when retrying cannot help
// (the server answered without the channel, the device lacks the transport).
type Step = 'channels' | 'token' | 'register' | 'done'
// What is running right now: never two attempts at once.
type Phase = 'idle' | 'channels' | 'token' | 'register'

function previewAddress(address: string): string {
	return address.length <= 12 ? address : `${address.slice(0, 12)}…`
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}

// iOS can leave a token request unanswered while offline: past this, the attempt has failed.
const TOKEN_TIMEOUT_MS = 60_000

export class PushSession {
	private step: Step = 'channels'
	private phase: Phase = 'idle'
	private stopped = false
	private selected: PushProvider | null = null
	private pendingAddress: string | null = null
	private lastFailure: string | null = null
	// Numbers each `start()`, so a late answer from an earlier one is not taken for this one's.
	private tokenAttempt = 0
	private tokenTimer: unknown = null
	private readonly timers: RetryTimers
	private readonly schedule: RetrySchedule
	private readonly unsubscribeTriggers: () => void
	private readonly log: (level: DiagnosticLogLevel, message: string) => void

	constructor(private readonly deps: StartPushDeps) {
		this.log = deps.log ?? logDiagnosticEvent
		this.timers = deps.timers ?? systemTimers
		this.schedule = createRetrySchedule(() => this.attempt(), this.timers)
		this.unsubscribeTriggers =
			deps.subscribeToRetryTriggers?.(() => this.schedule.nudge()) ?? (() => {})
	}

	start(): void {
		setPushDiagnosticsState({ status: 'registering', channel: null })
		this.schedule.runNow()
	}

	stop(): void {
		this.stopped = true
		this.clearTokenTimer()
		this.schedule.stop()
		this.unsubscribeTriggers()
		this.selected?.stop()
	}

	private get channel(): DeviceChannel | null {
		return this.selected?.channel ?? null
	}

	private attempt(): void {
		if (this.stopped || this.phase !== 'idle') return
		if (this.step === 'channels') void this.fetchChannels()
		else if (this.step === 'token') this.requestAddress()
		else if (this.step === 'register') void this.register()
	}

	private async fetchChannels(): Promise<void> {
		this.phase = 'channels'
		let announced: DeviceChannel[]
		try {
			announced = await this.deps.fetchAnnouncedChannels()
		} catch (error) {
			this.fail('channels', error)
			return
		}
		if (this.stopped) return
		const { selected, firstAvailable } = selectProvider(this.deps.providers, announced)
		if (!selected) {
			this.finish(
				firstAvailable
					? { status: 'channel-not-announced', channel: firstAvailable.channel }
					: { status: 'no-provider-available', channel: null },
			)
			return
		}
		this.selected = selected
		await this.prepare(selected.channel)
		if (this.stopped) return
		this.step = 'token'
		this.phase = 'idle'
		this.requestAddress()
	}

	// Once per session, before the first token request.
	private async prepare(channel: DeviceChannel): Promise<void> {
		try {
			// The provider selected at this launch may differ from the one that last
			// registered: deregister the stale address *before* `start()`, not racing it:
			// `start()` can persist the new registration before the old deregister resolves,
			// and a late `clearPushRegistration()` would then wipe the fresh one.
			const last = await loadPushRegistration()
			if (last && last.channel !== channel) {
				await this.deps.deregisterAddress(last.address)
				await clearPushRegistration()
			}
		} catch (error) {
			this.reportError(error)
		}
		void this.deps.ensureChannelAndPermission().catch((error) => this.reportError(error))
	}

	private requestAddress(): void {
		const provider = this.selected
		if (!provider) return
		this.phase = 'token'
		if (this.schedule.failures === 0) {
			setPushDiagnosticsState({ status: 'registering', channel: provider.channel })
		}
		this.tokenAttempt += 1
		const attempt = this.tokenAttempt
		this.clearTokenTimer()
		this.tokenTimer = this.timers.setTimeout(() => {
			if (this.isCurrentToken(attempt)) this.fail('token', new Error('no token after 60 s'))
		}, TOKEN_TIMEOUT_MS)
		try {
			provider.start(this.handlersFor(attempt))
		} catch (error) {
			this.fail('token', error)
		}
	}

	private isCurrentToken(attempt: number): boolean {
		return !this.stopped && this.phase === 'token' && attempt === this.tokenAttempt
	}

	private clearTokenTimer(): void {
		if (this.tokenTimer !== null) this.timers.clearTimeout(this.tokenTimer)
		this.tokenTimer = null
	}

	// An address is taken whichever `start()` it comes from; a failure only from the current one.
	private handlersFor(attempt: number): PushProviderHandlers {
		return {
			onAddress: (address) => this.onAddress(address),
			onAddressRevoked: () => this.onAddressRevoked(),
			// A push that fails to show says nothing about the registration: not in Diagnostic.
			onMessage: (raw) =>
				void handlePushMessage(raw, {
					...this.deps,
					onError: (error) => this.deps.onError?.(error),
				}),
			onError: (error) => {
				if (this.isCurrentToken(attempt)) this.fail('token', error)
			},
			onUnavailable: () => {
				if (this.isCurrentToken(attempt)) {
					this.finish({ status: 'no-provider-available', channel: null })
				}
			},
		}
	}

	private onAddress(address: string): void {
		if (this.stopped || !address) return
		this.clearTokenTimer()
		this.pendingAddress = address
		this.step = 'register'
		// A register in flight picks the newer address up when it settles.
		if (this.phase !== 'register') void this.register()
	}

	private async register(): Promise<void> {
		const channel = this.channel
		const address = this.pendingAddress
		if (!channel || !address) return
		this.phase = 'register'
		try {
			await persistPushRegistration({ channel, address })
			await this.deps.registerAddress({ channel, address })
		} catch (error) {
			if (this.registerAgainIfRenewed(address)) return
			this.fail('register', error)
			return
		}
		if (this.stopped || this.registerAgainIfRenewed(address)) return
		this.registered(channel, address)
	}

	private registerAgainIfRenewed(address: string): boolean {
		if (this.stopped || this.pendingAddress === address) return false
		void this.register()
		return true
	}

	private registered(channel: DeviceChannel, address: string): void {
		const attempts = this.schedule.failures + 1
		this.pendingAddress = null
		this.lastFailure = null
		this.step = 'done'
		this.phase = 'idle'
		this.schedule.done()
		setPushDiagnosticsState({
			status: 'registered',
			channel,
			addressPreview: previewAddress(address),
		})
		this.log('info', `push registered on ${channel} after ${attempts} attempt(s)`)
	}

	private onAddressRevoked(): void {
		if (this.stopped) return
		const channel = this.channel
		void loadPushRegistration()
			.then((last) => (last ? this.deps.deregisterAddress(last.address) : undefined))
			.then(() => clearPushRegistration())
			.then(() => {
				if (channel) setPushDiagnosticsState({ status: 'registering', channel })
			})
			.catch((error) => this.reportError(error))
	}

	private fail(step: Exclude<Step, 'done'>, error: unknown): void {
		this.clearTokenTimer()
		this.phase = 'idle'
		if (this.stopped) return
		const message = errorMessage(error)
		setPushDiagnosticsState({ status: 'retrying', channel: this.channel, message })
		// One line at the first failure and one each time the cause changes, not one per retry.
		const failure = `${step}: ${message}`
		if (failure !== this.lastFailure) {
			this.lastFailure = failure
			this.log('warn', `push registration failed (${failure}), retrying`)
		}
		this.schedule.failed()
	}

	private finish(state: Parameters<typeof setPushDiagnosticsState>[0]): void {
		this.clearTokenTimer()
		this.step = 'done'
		this.phase = 'idle'
		this.schedule.done()
		setPushDiagnosticsState(state)
	}

	private reportError(error: unknown): void {
		setPushDiagnosticsState({
			status: 'error',
			channel: this.channel,
			message: errorMessage(error),
		})
		this.deps.onError?.(error)
	}
}
