import { warnOnce } from './warn-once'

describe('warnOnce', () => {
	afterEach(() => {
		jest.restoreAllMocks()
	})

	it('warns once per context, and again for a different context', () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const emit = warnOnce('test')

		emit('a')
		emit('a')
		emit('b')

		expect(warn).toHaveBeenCalledTimes(2)
		expect(warn).toHaveBeenNthCalledWith(1, '[test] a')
		expect(warn).toHaveBeenNthCalledWith(2, '[test] b')
	})

	it('passes an error through as a second console.warn argument', () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const error = new Error('boom')
		const emit = warnOnce('test')

		emit('failed', error)

		expect(warn).toHaveBeenCalledWith('[test] failed', error)
	})

	it('keeps separate contexts independent across separate warnOnce instances', () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		warnOnce('a')('same')
		warnOnce('b')('same')

		expect(warn).toHaveBeenCalledTimes(2)
	})
})
