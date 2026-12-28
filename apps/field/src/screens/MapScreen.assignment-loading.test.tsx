import { Text } from 'react-native'

import { i18n, renderMapScreen } from './MapScreen.test-harness'

// The harness's own mock of `../lib/trpc` (a plain object: `import * as` would copy it).
const trpcMock: { useTRPC: () => Record<string, Record<string, unknown>> } =
	jest.requireMock('../lib/trpc')

// Before `assignment.myCurrent` answers, nothing says the user has no Moyen.
describe('MapScreen while the Assignment is not loaded yet', () => {
	afterEach(() => jest.restoreAllMocks())

	it('shows a loader, not the "no Moyen assigned" message', async () => {
		const useHarnessTRPC = trpcMock.useTRPC
		const pending = { queryKey: ['myAssignment'], queryFn: () => new Promise<never>(() => {}) }
		jest.spyOn(trpcMock, 'useTRPC').mockImplementation(() => {
			const client = useHarnessTRPC()
			const myCurrent = { queryOptions: () => pending }
			return { ...client, assignment: { ...client.assignment, myCurrent } }
		})
		const { renderer } = await renderMapScreen(null)

		const texts = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(texts).toContain(i18n.t('operations.loading'))
		expect(texts).not.toContain(i18n.t('field.asset.waiting'))
	})
})
