import type { ChannelKind } from './message-channels'

// The line under the channel tabs: which fil the open tab writes to.
export function channelSubtitleText(
	channel: ChannelKind,
	assignment: { assetName: string; teamName: string | null } | null | undefined,
	t: (key: string, opts?: Record<string, unknown>) => string,
): string {
	if (channel === 'asset') {
		return t('field.messages.channel.asset', {
			assetName: assignment?.assetName ?? t('field.messages.target.asset'),
		})
	}
	if (channel === 'team') {
		return t('field.messages.channel.team', {
			teamName: assignment?.teamName ?? t('field.messages.target.teamFallback'),
		})
	}
	return t('field.messages.channel.operation')
}
