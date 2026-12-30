import { latestWins } from './latest-wins'

function deferred() {
	let resolve: (done: boolean) => void = () => {}
	const promise = new Promise<boolean>((r) => {
		resolve = r
	})
	return { promise, resolve }
}

describe('latestWins', () => {
	it('waits for the call before, then applies only the last state asked', async () => {
		const queue = latestWins<string>((a, b) => a === b)
		const calls: string[] = []
		const slow = deferred()
		const apply = (value: string) => {
			calls.push(value)
			return value === 'shown' ? slow.promise : Promise.resolve(true)
		}
		const first = queue.request('shown', apply)
		await Promise.resolve()
		await Promise.resolve()
		// Ten quick changes while the first display is still running.
		for (let i = 0; i < 10; i++) void queue.request(i % 2 ? 'shown' : 'removed', apply)
		const last = queue.request('removed', apply)
		expect(calls).toEqual(['shown'])
		slow.resolve(true)
		await Promise.all([first, last])
		expect(calls).toEqual(['shown', 'removed'])
	})

	it('skips a state already on screen, unless forced or forgotten', async () => {
		const queue = latestWins<string>((a, b) => a === b)
		const apply = jest.fn(async () => true)
		await queue.request('removed', apply)
		await queue.request('removed', apply)
		expect(apply).toHaveBeenCalledTimes(1)
		await queue.request('removed', apply, { force: true })
		queue.forget()
		await queue.request('removed', apply)
		expect(apply).toHaveBeenCalledTimes(3)
	})

	it('tries again after a failed or throwing call', async () => {
		const queue = latestWins<string>((a, b) => a === b)
		const apply = jest
			.fn<Promise<boolean>, [string]>()
			.mockResolvedValueOnce(false)
			.mockRejectedValueOnce(new Error('refused'))
			.mockResolvedValue(true)
		await queue.request('removed', apply)
		await queue.request('removed', apply)
		await queue.request('removed', apply)
		await queue.request('removed', apply)
		expect(apply).toHaveBeenCalledTimes(3)
	})

	it('a forced request stays forced when a newer one replaces it', async () => {
		const queue = latestWins<string>((a, b) => a === b)
		const apply = jest.fn(async () => true)
		await queue.request('removed', apply)
		void queue.request('removed', apply, { force: true })
		await queue.request('removed', apply)
		expect(apply).toHaveBeenCalledTimes(2)
	})
})
