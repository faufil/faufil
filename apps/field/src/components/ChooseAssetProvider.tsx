import { useQuery } from '@tanstack/react-query'
import { type ReactNode, createContext, useContext, useMemo, useState } from 'react'

import { useLiveOperation } from '../hooks/useLiveOperation'
import { type NoAssetPrompt, resolveNoAssetPrompt } from '../lib/choose-asset'
import { useTRPC } from '../lib/trpc'
import { ChangeAssetSheet } from './ChangeAssetSheet'

interface ChooseAssetApi {
	// The server answered that this person holds no Moyen (never while loading).
	noAsset: boolean
	prompt: NoAssetPrompt
	open: () => void
}

const ChooseAssetContext = createContext<ChooseAssetApi>({
	noAsset: false,
	prompt: 'none',
	open: () => {},
})

// One « Choisir un moyen » sheet for the whole Operation, owned by MainTabs: the
// Map, « Moi » and Messages each open it in place, and read here what to offer.
export function ChooseAssetProvider(props: {
	operationId: string
	noAsset: boolean
	children: ReactNode
}) {
	const { operationId, noAsset } = props
	const trpc = useTRPC()
	const { data: operation } = useLiveOperation(operationId)
	const { data: role } = useQuery(trpc.operationMember.myRole.queryOptions({ operationId }))
	const [visible, setVisible] = useState(false)
	const prompt = resolveNoAssetPrompt({
		role,
		selfServiceAssetChangeEnabled: operation?.selfServiceAssetChangeEnabled,
	})
	const value = useMemo(
		() => ({ noAsset, prompt, open: () => setVisible(true) }),
		[noAsset, prompt],
	)
	return (
		<ChooseAssetContext.Provider value={value}>
			{props.children}
			<ChangeAssetSheet
				mode="choose"
				visible={visible}
				operationId={operationId}
				onClose={() => setVisible(false)}
			/>
		</ChooseAssetContext.Provider>
	)
}

export function useChooseAsset(): ChooseAssetApi {
	return useContext(ChooseAssetContext)
}
