import {
	__resetSignOutResidueForTests,
	consumeSignOutResidue,
	recordSignOutResidue,
} from './sign-out-residue-store'

beforeEach(() => {
	__resetSignOutResidueForTests()
})

// "la déconnexion explicite draine l'outbox avant d'effacer, et annonce le résidu
// non drainé s'il y en a." A module-level store, same shape as `session-revocation-store`:
// useSignOut.ts records here right before the login screen it's about to navigate to
// needs to read it, and that screen only exists after this hook's own component tree has
// already unmounted.
describe('sign-out residue store', () => {
	it('starts with nothing to announce', () => {
		expect(consumeSignOutResidue()).toBeNull()
	})

	it('records a positive count and hands it back once', () => {
		recordSignOutResidue(3)

		expect(consumeSignOutResidue()).toBe(3)
		// Consumed — a second read must not re-announce the same sign-out forever.
		expect(consumeSignOutResidue()).toBeNull()
	})

	it('ignores a zero or negative count — there is nothing to announce', () => {
		recordSignOutResidue(0)
		expect(consumeSignOutResidue()).toBeNull()

		recordSignOutResidue(-1)
		expect(consumeSignOutResidue()).toBeNull()
	})

	it('a later record replaces an unconsumed earlier one rather than accumulating', () => {
		recordSignOutResidue(2)
		recordSignOutResidue(5)

		expect(consumeSignOutResidue()).toBe(5)
	})
})
