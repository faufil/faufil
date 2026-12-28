import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { ParticipantsAddPeople } from './participants-add-people'

// The empty states of Participants (design-refs/2280, 10-regles-communes).

// A search with no result: « Aucune personne pour « … » » and the way back to the list.
export function ParticipantsNoMatch({ query, onClear }: { query: string; onClear: () => void }) {
	const { t } = useTranslation()
	if (query === '')
		return (
			<p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
				{t('operationMembers.noMatch')}
			</p>
		)
	return (
		<div className="flex flex-col items-center gap-2.5 border-t border-border px-5 py-7 text-center">
			<p className="font-semibold">{t('operationMembers.noMatchFor', { query })}</p>
			<Button size="sm" variant="outline" onClick={onClear}>
				{t('operationMembers.clearSearch')}
			</Button>
		</div>
	)
}

// No QR code and no invitation: « Créer un QR code », for who may create one.
export function NoActiveQr({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-col items-center gap-2.5 rounded-xl border border-border bg-card px-5 py-7 text-center">
			<p className="font-semibold">{t('operationMembers.noActiveQr')}</p>
			<ParticipantsAddPeople view="qr" onOpenChange={onOpenChange} />
		</div>
	)
}
