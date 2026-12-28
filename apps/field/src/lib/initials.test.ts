import { getInitials } from './initials'

describe('getInitials', () => {
	it('takes the first and last words initials for a multi-word name', () => {
		expect(getInitials('Jean Dupont')).toBe('JD')
		expect(getInitials('Marie Claire Dubois')).toBe('MD')
	})

	it('takes just the first letter for a single word', () => {
		expect(getInitials('Alice')).toBe('A')
	})

	it('uppercases and tolerates extra whitespace', () => {
		expect(getInitials('  jean   dupont  ')).toBe('JD')
	})

	it('returns an empty string for an empty name', () => {
		expect(getInitials('')).toBe('')
		expect(getInitials('   ')).toBe('')
	})
})
