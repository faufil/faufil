// An urgent Message says so in its title, before it is opened.
export function messageNotificationTitle(
	message: { authorName: string | null; urgent: boolean },
	t: (key: string, options?: Record<string, unknown>) => string,
): string {
	const author = message.authorName ?? t('field.messages.deletedAuthor')
	return message.urgent ? t('field.notifications.urgentMessageTitle', { author }) : author
}
