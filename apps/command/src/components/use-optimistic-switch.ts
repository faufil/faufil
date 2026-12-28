import { useEffect, useState } from 'react'

// What a setting's switch shows until the saved value catches up. It is never
// disabled while saving, so the focus stays on it and a second toggle works at once. `save`
// resolves to whether it was saved (setting-row.tsx's `useSettingSave().run`); a refusal puts
// the switch back on the real value.
export function useOptimisticSwitch(checked: boolean, save: (next: boolean) => Promise<boolean>) {
	const [optimistic, setOptimistic] = useState<boolean | null>(null)
	useEffect(() => {
		if (optimistic === checked) setOptimistic(null)
	}, [checked, optimistic])

	async function toggle(next: boolean) {
		setOptimistic(next)
		if (!(await save(next))) setOptimistic(null)
	}

	return { shown: optimistic ?? checked, toggle }
}
