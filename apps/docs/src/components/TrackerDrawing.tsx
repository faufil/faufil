import type { ReactNode } from 'react'

// Dessins des appareils de `src/trackers.ts`, faits pour cette page. Les couleurs viennent
// des classes `t-body`, `t-face`, `t-line` et `t-accent` de `css/trackers.css`.
const DRAWINGS = {
	phone: (
		<>
			<rect className="t-body" x="34" y="4" width="52" height="104" rx="10" />
			<rect className="t-face" x="39" y="13" width="42" height="82" rx="4" />
			<path className="t-track" d="M46 78 56 58l10 8 9-26" />
			<circle className="t-accent" cx="75" cy="38" r="5" />
		</>
	),
	card: (
		<>
			<rect className="t-body" x="14" y="24" width="92" height="62" rx="9" />
			<circle className="t-face" cx="86" cy="55" r="10" />
			<path className="t-line" d="M28 42h26M28 52h18" />
			<circle className="t-face" cx="30" cy="73" r="3" />
		</>
	),
	badge: (
		<>
			<path className="t-wire" d="M48 6h24v14H48z" />
			<rect className="t-body" x="28" y="18" width="64" height="88" rx="12" />
			<circle className="t-face" cx="60" cy="74" r="11" />
			<path className="t-line" d="M44 40a22 22 0 0 1 32 0M50 48a14 14 0 0 1 20 0" />
		</>
	),
	screen: (
		<>
			<rect className="t-body" x="76" y="2" width="8" height="34" rx="4" />
			<rect className="t-body" x="28" y="24" width="64" height="82" rx="8" />
			<rect className="t-face" x="36" y="33" width="48" height="46" rx="3" />
			<path className="t-ink" d="M43 45h26M43 56h34M43 67h18" />
			<circle className="t-face" cx="60" cy="93" r="6" />
		</>
	),
	board: (
		<>
			<rect className="t-body" x="16" y="30" width="88" height="52" rx="5" />
			<rect className="t-face" x="26" y="40" width="42" height="32" rx="2" />
			<rect className="t-face" x="78" y="44" width="16" height="16" rx="2" />
			<path
				className="t-wire"
				d="M26 30v-7M38 30v-7M50 30v-7M62 30v-7M26 89v-7M38 89v-7M50 89v-7M62 89v-7"
			/>
		</>
	),
	box: (
		<>
			<path className="t-wire" d="M96 46c18 0 14 34 22 34M96 58c10 0 8 34 16 34" />
			<rect className="t-body" x="12" y="28" width="86" height="54" rx="8" />
			<circle className="t-accent" cx="28" cy="44" r="4" />
			<circle className="t-face" cx="42" cy="44" r="4" />
			<path className="t-line" d="M26 64h42" />
		</>
	),
	pager: (
		<>
			<rect className="t-body" x="32" y="10" width="56" height="94" rx="10" />
			<circle className="t-face" cx="60" cy="64" r="14" />
			<path className="t-line" d="M46 28h28" />
			<circle className="t-accent" cx="48" cy="40" r="3.5" />
			<circle className="t-face" cx="60" cy="40" r="3.5" />
			<circle className="t-face" cx="72" cy="40" r="3.5" />
		</>
	),
	spot: (
		<>
			<rect className="t-body" x="30" y="8" width="60" height="98" rx="18" />
			<rect className="t-face" x="40" y="20" width="40" height="22" rx="8" />
			<circle className="t-face" cx="47" cy="58" r="7" />
			<circle className="t-face" cx="73" cy="58" r="7" />
			<rect className="t-face" x="42" y="78" width="36" height="14" rx="7" />
		</>
	),
	puck: (
		<>
			<rect className="t-body" x="22" y="24" width="76" height="64" rx="16" />
			<circle className="t-face" cx="60" cy="56" r="13" />
			<circle className="t-accent" cx="36" cy="38" r="3.5" />
			<circle className="t-face" cx="84" cy="38" r="3.5" />
		</>
	),
	inreach: (
		<>
			<rect className="t-body" x="66" y="2" width="14" height="32" rx="6" />
			<rect className="t-body" x="34" y="20" width="52" height="88" rx="13" />
			<rect className="t-face" x="42" y="38" width="36" height="32" rx="3" />
			<path className="t-ink" d="M48 48h24M48 58h15" />
			<circle className="t-face" cx="60" cy="88" r="8" />
		</>
	),
	messenger: (
		<>
			<rect className="t-body" x="24" y="18" width="72" height="78" rx="16" />
			<rect className="t-face" x="36" y="32" width="48" height="24" rx="3" />
			<path className="t-ink" d="M43 44h28" />
			<circle className="t-face" cx="44" cy="76" r="7" />
			<circle className="t-face" cx="76" cy="76" r="7" />
		</>
	),
	zoleo: (
		<>
			<rect className="t-body" x="26" y="10" width="68" height="94" rx="24" />
			<circle className="t-face" cx="60" cy="44" r="16" />
			<rect className="t-face" x="42" y="74" width="14" height="14" rx="5" />
			<rect className="t-face" x="64" y="74" width="14" height="14" rx="5" />
		</>
	),
	stick: (
		<>
			<rect className="t-body" x="40" y="4" width="40" height="104" rx="14" />
			<circle className="t-face" cx="60" cy="34" r="9" />
			<rect className="t-face" x="50" y="60" width="20" height="30" rx="6" />
		</>
	),
	disc: (
		<>
			<circle className="t-body" cx="60" cy="56" r="44" />
			<circle className="t-face" cx="60" cy="56" r="31" />
		</>
	),
	loop: (
		<path
			className="t-body"
			fillRule="evenodd"
			d="M60 6a24 24 0 0 1 24 24v52a24 24 0 0 1-48 0V30A24 24 0 0 1 60 6m0 11a13 13 0 0 0-13 13v6a13 13 0 0 0 26 0v-6a13 13 0 0 0-13-13"
		/>
	),
	tag: (
		<>
			<path className="t-wire" d="M52 16a8 8 0 0 1 16 0v8H52z" />
			<circle className="t-body" cx="60" cy="64" r="40" />
			<circle className="t-line" cx="60" cy="64" r="26" />
		</>
	),
}

export type TrackerDrawingName = keyof typeof DRAWINGS

/** Décoratif : le nom de l'appareil est écrit dans la fiche. */
export default function TrackerDrawing({ name }: { name: TrackerDrawingName }): ReactNode {
	return (
		<svg viewBox="0 0 120 112" aria-hidden="true" focusable="false">
			{DRAWINGS[name]}
		</svg>
	)
}
