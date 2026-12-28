import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'

import { type ParametresSection, parametresTo } from './parametres-sections'

// A real link to a settings section, so a middle click opens it in a new tab.
// It keeps the camera search params, like the other workspace tabs.
export function ParametresLink({
	operationId,
	section,
	...props
}: {
	operationId: string
	section: ParametresSection
} & Omit<ComponentProps<'a'>, 'href'>) {
	return (
		<Link to={parametresTo(section)} params={{ operationId }} search={(prev) => prev} {...props} />
	)
}
