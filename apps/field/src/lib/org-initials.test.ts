import { getOrgInitials } from './org-initials'

describe('getOrgInitials', () => {
	it('leaves an already-short tag unchanged', () => {
		expect(getOrgInitials('RC')).toBe('RC')
		expect(getOrgInitials('A')).toBe('A')
	})

	it('reduces a single long word to its first two characters', () => {
		expect(getOrgInitials('NAVIS')).toBe('NA')
		expect(getOrgInitials('SECOURSVAL')).toBe('SE')
	})

	it('takes the first and last word initials for a composed tag', () => {
		expect(getOrgInitials('Secours Val')).toBe('SV')
	})

	it('returns an empty string for an empty or blank tag', () => {
		expect(getOrgInitials('')).toBe('')
		expect(getOrgInitials('   ')).toBe('')
	})
})
