import { Check, Copy, Eye, EyeOff, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const key = 'instanceAdmin.secretOnce'

// « fauf_ag_7Kp2…Qx9m »: enough of a key to recognise it, not to use it.
export function shortSecret(secret: string): string {
	return secret.length <= 16 ? secret : `${secret.slice(0, 12)}…${secret.slice(-4)}`
}

function maskSecret(secret: string): string {
	return secret.length <= 16
		? '•'.repeat(secret.length)
		: `${secret.slice(0, 12)}${'•'.repeat(24)}${secret.slice(-4)}`
}

// (mockups agents-16 to agents-18) — a copy button that says « Copié » once used.
export function CopyButton({
	value,
	label,
	iconOnly = false,
	className,
}: {
	value: string
	label: string
	iconOnly?: boolean
	className?: string
}) {
	const { t } = useTranslation()
	const [copied, setCopied] = useState(false)
	const Icon = copied ? Check : Copy
	return (
		<Button
			type="button"
			variant={iconOnly ? 'ghost' : 'outline'}
			size={iconOnly ? 'icon-sm' : 'sm'}
			aria-label={iconOnly ? label : undefined}
			className={className}
			onClick={async () => {
				await navigator.clipboard.writeText(value)
				setCopied(true)
			}}
		>
			<Icon aria-hidden />
			{iconOnly ? null : copied ? t(`${key}.copied`) : label}
		</Button>
	)
}

// A key or a secret the server sends once: masked until asked, with « Copier ».
// It lives inside the dialog that created it, never in a banner above a list.
type SecretOnceProps = { secret: string; label?: string; className?: string }

export function SecretOnce({ secret, label, className }: SecretOnceProps) {
	const { t } = useTranslation()
	const [shown, setShown] = useState(false)
	return (
		<div
			role="note"
			className={cn(
				'flex min-w-0 flex-col gap-2 rounded-lg bg-warning/25 p-3 text-foreground',
				className,
			)}
		>
			<p className="flex items-center gap-1.5 text-sm font-medium">
				<TriangleAlert className="size-4" aria-hidden />
				{label ?? t(`${key}.title`)}
			</p>
			{/* A zero-width, scrolling key never widens the dialog, whatever wraps it. Its
			    scrollbar stays hidden so the field keeps its height where bars take room; the key
			    still scrolls, and « Copier » gives it whole. */}
			<div className="flex items-center gap-2">
				<code className="w-0 min-w-0 flex-1 overflow-x-auto rounded-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border bg-card px-3 py-2 font-mono text-sm whitespace-nowrap text-card-foreground">
					{shown ? secret : maskSecret(secret)}
				</code>
				<Button
					type="button"
					variant="outline"
					size="icon"
					aria-label={t(shown ? `${key}.hide` : `${key}.show`)}
					aria-pressed={shown}
					onClick={() => setShown((value) => !value)}
				>
					{shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
				</Button>
				<CopyButton value={secret} label={t(`${key}.copy`)} />
			</div>
		</div>
	)
}
