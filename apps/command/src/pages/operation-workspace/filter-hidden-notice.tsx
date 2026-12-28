import { useTranslation } from 'react-i18next'

// « N moyens masqués · Tout afficher » — the way back from a filter that hides rows.
export function FilterHiddenNotice({
	count,
	onShowAll,
}: {
	count: number
	onShowAll: () => void
}) {
	const { t } = useTranslation()
	return (
		<p data-testid="filter-hidden-notice" className="text-center text-xs text-muted-foreground">
			{t('workspace.equipes.hiddenCount', { count })} ·{' '}
			<button type="button" className="text-primary underline" onClick={onShowAll}>
				{t('workspace.equipes.showAll')}
			</button>
		</p>
	)
}
