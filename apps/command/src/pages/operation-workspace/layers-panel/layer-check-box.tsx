import { useEffect, useRef } from 'react'

import type { CheckState } from '@/lib/layer-tree/visibility'

// The box of a row: « afficher sur ma carte ». A dash when only part of
// a Calque's content is shown. Shared by the tab's tree and the map's floating tree.
export function LayerCheckBox({
	state,
	label,
	onChange,
}: {
	state: CheckState
	label: string
	onChange: () => void
}) {
	const ref = useRef<HTMLInputElement>(null)
	useEffect(() => {
		if (ref.current) ref.current.indeterminate = state === 'indeterminate'
	}, [state])
	return (
		<input
			ref={ref}
			type="checkbox"
			aria-label={label}
			checked={state !== 'unchecked'}
			onChange={onChange}
			className="size-4 shrink-0 cursor-pointer accent-primary"
		/>
	)
}
