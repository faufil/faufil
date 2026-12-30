import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { type AssetLook, AssetLooksValue } from './asset-look'
import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'
import { MessagesComposer } from './messages-composer'
import { resolveContextLine } from './messages-conversation-header'

// « Sans utilisateur » on a Moyen nobody is assigned to: card, compact row and Messages.

const workspace: { current: Record<string, unknown> | null } = { current: null }
vi.mock('./workspace-context', async (importOriginal) => ({
	...(await importOriginal<typeof import('./workspace-context')>()),
	useOptionalOperationWorkspace: () => workspace.current,
}))

const available = { code: 'available', label: 'Disponible', color: '#15803d' }
const located = {
	lastCapturedAt: new Date().toISOString(),
} as AssetRowItemProps['asset']['position']
const crew = [
	{ id: 'a1', userId: 'u1', userName: 'Marion Peyre', userImage: null, assetId: 'asset-1' },
] as unknown as AssetRowItemProps['asset']['crew']
const base = { isReadOnlyViewer: false, canManage: true, status: available }

describe('Moyen card without a user', () => {
	it('says « Sans utilisateur » with a position too, read by a screen reader', () => {
		renderRow({ ...base, position: located })
		expect(screen.getByTestId('moyen-no-user').textContent).toBe('workspace.moyenLine.noUser')
	})

	it('puts « Sans position » after it once the Operation is open', () => {
		workspace.current = { operation: { status: 'ACTIVE' } }
		try {
			renderRow(base)
			const line = screen.getByTestId('asset-row-line-2')
			const marks = [...line.querySelectorAll('[data-testid^="moyen-no-"]')]
			expect(marks.map((mark) => mark.getAttribute('data-testid'))).toEqual([
				'moyen-no-user',
				'moyen-no-position',
			])
		} finally {
			workspace.current = null
		}
	})

	it('keeps the destination of a Moyen sent somewhere', () => {
		renderRow({
			...base,
			status: { code: 'en_route', label: 'En route', color: '#1d4ed8' },
			position: located,
			dispatchProgress: {
				poiName: 'Point d’écoute 1',
				kind: 'poi',
				distanceMeters: 1200,
				durationSeconds: 480,
				approximate: false,
				arrivedAt: null,
			},
		})
		expect(screen.getByTestId('moyen-destination').textContent).toContain('Point d’écoute 1')
		expect(screen.queryByTestId('moyen-no-user')).toBeNull()
	})

	it('lets an open Alerte take its place', () => {
		renderRow({ ...base, position: located, alarm: { cause: 'signal_lost', openedAt: new Date() } })
		expect(screen.queryByTestId('moyen-no-user')).toBeNull()
	})

	it('shows the pictogram after the name in the compact row, only without a crew', () => {
		const { unmount } = renderRow({ ...base, compact: true, position: located })
		expect(screen.getByRole('img', { name: 'workspace.moyenLine.noUser' })).toBeTruthy()
		unmount()
		renderRow({ ...base, compact: true, position: located, crew })
		expect(screen.queryByTestId('compact-no-user')).toBeNull()
	})
})

describe('Messages fil of a Moyen without a user', () => {
	const looks = (lookCrew: AssetLook['crew']) =>
		new Map([['asset-1', { crew: lookCrew } as unknown as AssetLook]])
	const props = {
		composerRef: createRef<HTMLTextAreaElement>(),
		threadLabel: 'Binôme Romeyer',
		draft: 'Bonjour',
		onDraftChange: vi.fn(),
		urgent: false,
		onUrgentChange: vi.fn(),
		onKeyDown: vi.fn(),
		isSending: false,
		lockedReason: null,
	}

	it('warns above the field, and the message can still be sent', () => {
		const onSend = vi.fn()
		render(
			<AssetLooksValue value={looks([])}>
				<MessagesComposer {...props} onSend={onSend} targetAssetId="asset-1" />
			</AssetLooksValue>,
		)
		expect(screen.getByTestId('composer-no-user').textContent).toBe(
			'workspace.moyenLine.noUser. workspace.messages.noUserNotice',
		)
		fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.send' }))
		expect(onSend).toHaveBeenCalledOnce()
	})

	it('has no warning when someone reads the fil', () => {
		render(
			<AssetLooksValue value={looks([{ id: 'u1', name: 'Marion Peyre', image: null }])}>
				<MessagesComposer {...props} onSend={vi.fn()} targetAssetId="asset-1" />
			</AssetLooksValue>,
		)
		expect(screen.queryByTestId('composer-no-user')).toBeNull()
	})

	it('says « Sans utilisateur » under the name, in place of the last contact', () => {
		const t = (key: string, options?: Record<string, unknown>) =>
			options ? `${key}(${Object.values(options).join(',')})` : key
		const target = {
			targetType: 'asset' as const,
			targetOrganizationId: null,
			targetTeamId: null,
			targetAssetId: 'asset-1',
		}
		const assets = [{ id: 'asset-1', teamId: 'team-1' }] as never[]
		const teams = [{ id: 'team-1', name: 'Patrouilles' }] as never[]
		expect(resolveContextLine(target, teams, assets, new Map(), t, true)).toBe(
			'workspace.messages.context.asset(Patrouilles,workspace.moyenLine.noUser)',
		)
		expect(resolveContextLine(target, teams, assets, new Map(), t)).not.toContain('noUser')
	})
})
