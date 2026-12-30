import { translate } from '@docusaurus/Translate'
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { DOC_MODES, type DocMode } from '../doc-mode'
import Icon from './Icon'
import { setDocMode, useDocMode } from './doc-mode-client'

// Le choix « Cloud | Auto-hébergement » de la barre du haut (maquette
// docs/design-refs/2946-doc-cloud-auto-hebergement, captures 01 et 11). Sur ordinateur, un
// bouton double ; sur téléphone, un bouton compact qui ouvre un menu. Le CSS montre le mode en
// cours d'après `<html data-doc-mode>`, avant même que React prenne la main.

const ICON: Record<DocMode, string> = { cloud: 'cloud', self: 'server' }

function modeLabel(mode: DocMode): string {
	return mode === 'cloud'
		? translate({ id: 'faufil.docMode.cloud', message: 'Cloud' })
		: translate({ id: 'faufil.docMode.self', message: 'Self-hosted' })
}

function modeHint(mode: DocMode): string {
	return mode === 'cloud'
		? translate({ id: 'faufil.docMode.cloudHint', message: 'You use faufil.app' })
		: translate({ id: 'faufil.docMode.selfHint', message: 'Faufil runs on your server' })
}

const groupLabel = () => translate({ id: 'faufil.docMode.label', message: 'Documentation for' })

function ModeButtons({ mode }: { mode?: DocMode }): ReactNode {
	return (
		// biome-ignore lint/a11y/useSemanticElements: deux boutons bascule, pas un formulaire à légende
		<div className="doc-mode-switch__buttons" role="group" aria-label={groupLabel()}>
			{DOC_MODES.map((value) => (
				<button
					key={value}
					type="button"
					className={`doc-mode-switch__button doc-mode-switch__button--${value}`}
					aria-pressed={mode === value}
					onClick={() => setDocMode(value)}
				>
					<Icon name={ICON[value]} />
					{modeLabel(value)}
				</button>
			))}
		</div>
	)
}

function useCloseOnOutsideClick(open: boolean, close: () => void) {
	const ref = useRef<HTMLDivElement>(null)
	useEffect(() => {
		if (!open) return
		const onPointer = (event: PointerEvent) => {
			if (!ref.current?.contains(event.target as Node)) close()
		}
		document.addEventListener('pointerdown', onPointer)
		return () => document.removeEventListener('pointerdown', onPointer)
	}, [open, close])
	return ref
}

/** Flèches haut et bas d'un élément du menu à l'autre. */
function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
	if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
	event.preventDefault()
	const items: HTMLElement[] = Array.from(
		event.currentTarget.querySelectorAll<HTMLElement>('[role=menuitemradio]'),
	)
	const index = items.indexOf(document.activeElement as HTMLElement)
	const step = event.key === 'ArrowDown' ? 1 : -1
	items[(index + step + items.length) % items.length]?.focus()
}

function ModeMenu({ mode }: { mode?: DocMode }): ReactNode {
	const [open, setOpen] = useState(false)
	const toggle = useRef<HTMLButtonElement>(null)
	const close = useCallback(() => setOpen(false), [])
	const ref = useCloseOnOutsideClick(open, close)
	const menu = useRef<HTMLDivElement>(null)
	useEffect(() => {
		if (open)
			menu.current?.querySelector<HTMLElement>('[aria-checked=true], [role=menuitemradio]')?.focus()
	}, [open])
	const choose = (value: DocMode) => {
		setDocMode(value)
		setOpen(false)
		toggle.current?.focus()
	}
	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === 'Escape') {
			setOpen(false)
			toggle.current?.focus()
		} else moveFocus(event)
	}
	return (
		<div className="doc-mode-switch__compact" ref={ref}>
			<button
				ref={toggle}
				type="button"
				className="doc-mode-switch__toggle"
				aria-haspopup="menu"
				aria-expanded={open}
				aria-label={mode ? `${groupLabel()} ${modeLabel(mode)}` : groupLabel()}
				onClick={() => setOpen(!open)}
			>
				{DOC_MODES.map((value) => (
					<span
						key={value}
						className={`doc-mode-switch__current doc-mode-switch__current--${value}`}
					>
						<Icon name={ICON[value]} />
						{modeLabel(value)}
					</span>
				))}
				<Icon name="chevron-down" className="doc-mode-switch__chevron" />
			</button>
			{open && (
				<div
					ref={menu}
					className="doc-mode-switch__menu"
					role="menu"
					aria-label={groupLabel()}
					onKeyDown={onKeyDown}
				>
					{DOC_MODES.map((value) => (
						<button
							key={value}
							type="button"
							role="menuitemradio"
							aria-checked={mode === value}
							className="doc-mode-switch__option"
							onClick={() => choose(value)}
						>
							<Icon name={ICON[value]} className="doc-mode-switch__option-icon" />
							<span className="doc-mode-switch__option-text">
								<strong>{modeLabel(value)}</strong>
								<span>{modeHint(value)}</span>
							</span>
							{mode === value && <Icon name="check" className="doc-mode-switch__check" />}
						</button>
					))}
				</div>
			)}
		</div>
	)
}

/** Le choix du mode dans la barre du haut. Rien dans le menu du téléphone, qui l'a déjà en haut. */
export default function DocModeSwitch({ mobile }: { mobile?: boolean }): ReactNode {
	const mode = useDocMode()
	if (mobile) return null
	return (
		<div className="doc-mode-switch">
			<ModeButtons mode={mode} />
			<ModeMenu mode={mode} />
		</div>
	)
}
