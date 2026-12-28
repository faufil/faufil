import { findSmsLinks } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { MessageSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The hash of the first whole `/s#` link in a pasted text, null when there is none. */
export function pastedSmsHash(text: string): string | null {
	const found = findSmsLinks(text).find(
		({ link, error }) => error === null && /^https?:\/\/[^/]+\/s#/.test(link),
	)
	return found ? found.link.slice(found.link.indexOf('#') + 1) : null
}

// A Faufil SMS pasted here carries signed records: the `/sms` page reads them, with
// their time, and confirms each one, so it is offered instead of reading coordinates.
export function PastedSmsLink({ hash }: { hash: string }) {
	const { t } = useTranslation()
	return (
		<output className="flex flex-wrap items-center gap-1.5 text-sm text-primary">
			<MessageSquare className="size-4 shrink-0" aria-hidden="true" />
			{t('smsLink.pasted')}
			<Link to="/sms" hash={hash} className="font-medium underline underline-offset-2">
				{t('smsLink.openPasted')}
			</Link>
		</output>
	)
}
