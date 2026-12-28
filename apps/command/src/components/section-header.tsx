import type { ReactNode } from 'react'

interface SectionHeaderProps {
	title: ReactNode
	level?: 'page' | 'section'
	actions?: ReactNode
}

export function SectionHeader({ title, level = 'page', actions }: SectionHeaderProps) {
	return (
		<div className="flex items-center justify-between">
			{level === 'page' ? (
				<h2 className="text-xl font-semibold">{title}</h2>
			) : (
				<h3 className="text-lg font-medium">{title}</h3>
			)}
			{actions}
		</div>
	)
}
