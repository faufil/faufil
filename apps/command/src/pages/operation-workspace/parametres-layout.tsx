import { Outlet, useLocation } from '@tanstack/react-router'

import { canManageFakeMoyens } from '@/lib/fake-moyens'

import { ParametresHeader } from './parametres-header'
import { ParametresLockBanner } from './parametres-lock-banner'
import { ParametresNav } from './parametres-nav'
import { participantsOf } from './parametres-overview'
import { PARAMETRES_SECTIONS, type ParametresSection } from './parametres-sections'
import { useWorkspaceLayout } from './phone/phone-layout'
import { PhoneParametresTopBar } from './phone/phone-parametres-header'
import { PARAMETRES_LAYOUT_CLASS } from './phone/phone-parametres-layout'
import { useOperationWorkspace } from './workspace-context'

// The Paramètres tab is a layout: the sub-nav (active state from the route)
// + the section header (also from the route) + an Outlet the sections render into; what
// they share lives here. `min-w-0` on both boxes, or a flex item won't shrink
// below its content and the section runs off the right edge under ~1 200 px.
export function ParametresLayout() {
	const ws = useOperationWorkspace()
	const layout = useWorkspaceLayout()
	const segment = useLocation({ select: (l) => l.pathname.split('/').pop() })
	const section = (PARAMETRES_SECTIONS as readonly string[]).includes(segment ?? '')
		? (segment as ParametresSection)
		: 'vue-ensemble'

	if (!ws.operation) return null
	const showFauxMoyens = canManageFakeMoyens(ws.operation, ws.canManageOps)
	const counts = {
		participants: ws.members && participantsOf(ws.members).length,
		moyens: ws.assets?.length,
		'types-moyens': ws.assetTypes?.length,
		'types-poi': ws.poiTypes?.length,
		'types-zones': ws.zoneTypes?.length,
	}

	// One tree for both layouts, so crossing 768 px keeps the section (and
	// what is typed in it) mounted: only the boxes' classes, the sub-nav and the top bar change.
	// The banner and the header keep their slot too, or an open header dialog closes.
	const phone = layout === 'phone'
	const boxes = PARAMETRES_LAYOUT_CLASS[layout]
	return (
		<div className={boxes.root}>
			{!phone && (
				<ParametresNav
					operationId={ws.operationId}
					showFauxMoyens={showFauxMoyens}
					counts={counts}
				/>
			)}
			<div className={boxes.content}>
				{phone ? <PhoneParametresTopBar section={section} /> : null}
				<ParametresLockBanner section={section} />
				<ParametresHeader section={section} phone={phone} />
				<Outlet />
			</div>
		</div>
	)
}
