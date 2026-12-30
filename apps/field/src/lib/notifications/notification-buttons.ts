import {
	IN_APP_ACTIONS,
	NOTIFICATION_CATEGORIES,
	type NotificationAction,
	type NotificationCategory,
} from '@faufil/domain'
import type { AndroidAction, IOSNotificationCategory } from 'react-native-notify-kit'

type Translate = (key: string) => string

// A button on a notification, its text already in the person's language.
export interface NotificationButton {
	id: NotificationAction
	title: string
	// « Répondre »: the hint in the text field.
	placeholder?: string
}

const TITLE_KEYS: Record<NotificationAction, string> = {
	acknowledge: 'field.notifications.actions.acknowledge',
	map: 'field.notifications.actions.map',
	reply: 'field.notifications.actions.reply',
	accept: 'field.notifications.actions.accept',
	route: 'field.notifications.actions.route',
	arrived: 'field.notifications.actions.arrived',
	open: 'field.notifications.actions.open',
}

export function buttonsOf(category: NotificationCategory, t: Translate): NotificationButton[] {
	return NOTIFICATION_CATEGORIES[category].map((id) => ({
		id,
		title: t(TITLE_KEYS[id]),
		...(id === 'reply' ? { placeholder: t('field.notifications.actions.replyPlaceholder') } : {}),
	}))
}

// Android: a button that opens the app goes through the unlock; the others answer from the
// notification, « Répondre » with a text field.
export function androidActions(buttons: readonly NotificationButton[]): AndroidAction[] {
	return buttons.map(({ id, title, placeholder }) => ({
		title,
		pressAction: IN_APP_ACTIONS.has(id) ? { id, launchActivity: 'default' } : { id },
		...(id === 'reply' ? { input: { allowFreeFormInput: true, placeholder } } : {}),
	}))
}

// iPhone: every category the pushes may name, registered together. `foreground` opens the app.
export function iosCategories(t: Translate): IOSNotificationCategory[] {
	return (Object.keys(NOTIFICATION_CATEGORIES) as NotificationCategory[]).map((category) => ({
		id: category,
		actions: buttonsOf(category, t).map(({ id, title, placeholder }) => ({
			id,
			title,
			...(IN_APP_ACTIONS.has(id) ? { foreground: true } : {}),
			...(id === 'reply'
				? {
						input: {
							placeholderText: placeholder,
							buttonText: t('field.notifications.actions.send'),
						},
					}
				: {}),
		})),
	}))
}
