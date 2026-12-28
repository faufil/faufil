import type { ReactNode, Ref } from 'react'

import { FaufilLogo } from '@/components/faufil-logo'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { cn } from '@/lib/utils'

// Shell of every pre-authentication screen: App Terrain's green banner behind a white
// card. « Étape 1 sur 2 », a title focused on each step, `wide` for the Activity step.
type StepProps = { stepLabel?: string; titleRef?: Ref<HTMLHeadingElement>; wide?: boolean }
const CARD = {
	narrow: '-mt-8 max-w-sm',
	wide: 'max-w-[70rem] overflow-visible rounded-none sm:-mt-8 sm:rounded-xl md:[--card-spacing:--spacing(9)]',
}
const TITLE = { narrow: 'text-base font-medium', wide: 'text-2xl font-semibold' }

export function AuthLayout(
	props: StepProps & { title: ReactNode; subtitle?: ReactNode; children: ReactNode },
) {
	const { title, subtitle, children, stepLabel, titleRef, wide = false } = props
	const size = wide ? 'wide' : 'narrow'
	return (
		<div className="flex min-h-screen flex-col bg-background">
			<div className="flex items-center justify-between bg-primary px-5 py-4">
				<FaufilLogo variant="onPrimary" />
				{/* The switcher's ghost trigger inherits this wrapper's text color. */}
				<div className="text-primary-foreground">
					<LanguageSwitcher />
				</div>
			</div>
			<div className={cn('flex flex-1 items-start justify-center', wide ? 'sm:p-4' : 'p-4')}>
				<Card className={cn('w-full shadow-lg', CARD[size])}>
					<CardHeader className={cn('gap-1', wide ? 'text-left' : 'items-center text-center')}>
						{stepLabel && <p className="text-sm text-muted-foreground">{stepLabel}</p>}
						<h1
							ref={titleRef}
							tabIndex={titleRef ? -1 : undefined}
							className={cn('font-heading leading-snug outline-none', TITLE[size])}
						>
							{title}
						</h1>
						{subtitle}
					</CardHeader>
					<CardContent>{children}</CardContent>
				</Card>
			</div>
		</div>
	)
}
