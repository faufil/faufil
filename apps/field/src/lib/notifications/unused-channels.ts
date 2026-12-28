import notifyKit from 'react-native-notify-kit'

// Android drops what is posted to a deleted channel, pending triggers included, and removes
// what it shows. A replaced channel therefore goes only once no pending trigger and no shown
// notification names it; a later call deletes the ones kept this time. Android only. Throws
// when notify-kit can't answer: the caller decides what a kept channel means.
export async function deleteUnusedChannels(ids: readonly string[]): Promise<void> {
	const [triggers, shown] = await Promise.all([
		notifyKit.getTriggerNotifications(),
		notifyKit.getDisplayedNotifications(),
	])
	const used = new Set(
		[...triggers, ...shown].map(({ notification }) => notification.android?.channelId),
	)
	for (const id of ids) {
		if (!used.has(id)) await notifyKit.deleteChannel(id)
	}
}
