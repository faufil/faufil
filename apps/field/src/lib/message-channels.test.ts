import {
	availableChannels,
	channelUnreadCount,
	channelWriteTarget,
	messageChannel,
	organizationThreadLabel,
} from './message-channels'

const withTeam = { assetId: 'asset-mine', teamId: 'team-1' }
const withoutTeam = { assetId: 'asset-mine', teamId: null }

describe('availableChannels', () => {
	it('shows all three tabs when the Moyen carries a Team', () => {
		expect(availableChannels(withTeam)).toEqual(['asset', 'team', 'operation'])
	})

	it('drops "Mon équipe" when the Moyen has no Team', () => {
		expect(availableChannels(withoutTeam)).toEqual(['asset', 'operation'])
	})

	it('shows only "Tous" without an active Assignment', () => {
		expect(availableChannels(null)).toEqual(['operation'])
	})
})

function targetable(overrides: Partial<Parameters<typeof messageChannel>[0]> = {}) {
	return {
		targetType: 'operation' as const,
		targetTeamId: null,
		targetAssetId: null,
		...overrides,
	}
}

describe('messageChannel', () => {
	it('routes an "operation" message to the operation channel', () => {
		expect(messageChannel(targetable({ targetType: 'operation' }), withTeam)).toBe('operation')
	})

	it('folds an "organization" message into the operation channel', () => {
		expect(messageChannel(targetable({ targetType: 'organization' }), withTeam)).toBe('operation')
	})

	it('routes an "asset" message matching the reader’s own Moyen to the asset channel', () => {
		expect(
			messageChannel(targetable({ targetType: 'asset', targetAssetId: 'asset-mine' }), withTeam),
		).toBe('asset')
	})

	it('routes an "asset" message for a different Moyen to no channel', () => {
		expect(
			messageChannel(targetable({ targetType: 'asset', targetAssetId: 'asset-other' }), withTeam),
		).toBeNull()
	})

	it('routes a "team" message matching the reader’s own Team to the team channel', () => {
		expect(
			messageChannel(targetable({ targetType: 'team', targetTeamId: 'team-1' }), withTeam),
		).toBe('team')
	})

	it('routes a "team" message to no channel without an active Assignment', () => {
		expect(
			messageChannel(targetable({ targetType: 'team', targetTeamId: 'team-1' }), null),
		).toBeNull()
	})

	it('routes an "asset" message to no channel without an active Assignment', () => {
		expect(
			messageChannel(targetable({ targetType: 'asset', targetAssetId: 'asset-mine' }), null),
		).toBeNull()
	})
})

describe('channelWriteTarget (the open tab is the target, always)', () => {
	it('writes to the reader’s own Moyen from the asset channel', () => {
		expect(channelWriteTarget('asset', withTeam)).toEqual({
			targetType: 'asset',
			targetAssetId: 'asset-mine',
		})
	})

	it('writes to the reader’s own Team from the team channel', () => {
		expect(channelWriteTarget('team', withTeam)).toEqual({
			targetType: 'team',
			targetTeamId: 'team-1',
		})
	})

	it('writes to the whole Operation from the operation channel', () => {
		expect(channelWriteTarget('operation', withTeam)).toEqual({ targetType: 'operation' })
	})
})

describe('channelUnreadCount', () => {
	const threads = [
		{ targetType: 'operation' as const, targetTeamId: null, targetAssetId: null, unreadCount: 2 },
		{
			targetType: 'organization' as const,
			targetTeamId: null,
			targetAssetId: null,
			unreadCount: 1,
		},
		{
			targetType: 'team' as const,
			targetTeamId: 'team-1',
			targetAssetId: null,
			unreadCount: 3,
		},
		{
			targetType: 'asset' as const,
			targetTeamId: null,
			targetAssetId: 'asset-mine',
			unreadCount: 0,
		},
	]

	it('sums the operation and organization threads onto the operation channel', () => {
		expect(channelUnreadCount('operation', threads, withTeam)).toBe(3)
	})

	it('reads the team thread’s own count for the team channel', () => {
		expect(channelUnreadCount('team', threads, withTeam)).toBe(3)
	})

	it('reads zero for the asset channel when its thread has no unread', () => {
		expect(channelUnreadCount('asset', threads, withTeam)).toBe(0)
	})
})

describe('organizationThreadLabel', () => {
	it('finds the organization thread’s label', () => {
		expect(
			organizationThreadLabel([
				{ targetType: 'operation', label: 'Tous' },
				{ targetType: 'organization', label: 'Secours du Val' },
			]),
		).toBe('Secours du Val')
	})

	it('returns null in a mono-Organization Operation, where no organization thread exists', () => {
		expect(organizationThreadLabel([{ targetType: 'operation', label: 'Tous' }])).toBeNull()
	})
})
