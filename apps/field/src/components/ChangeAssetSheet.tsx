import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLiaisonState } from '../hooks/useLiaison'
import { type JoinFailure, classifyJoinFailure, classifyListFailure } from '../lib/choose-asset'
import { useTRPC } from '../lib/trpc'
import { AvailableAssetListStep } from './AvailableAssetListStep'
import type { AvailableAsset } from './AvailableAssetRow'
import { BottomSheet } from './BottomSheet'
import { ChangeAssetConfirmStep, FEEDBACK_KEYS } from './ChangeAssetConfirmStep'
import { CreateMyAssetButton } from './CreateMyAssetButton'
import { CreateMyAssetView } from './CreateMyAssetView'

interface Props {
	visible: boolean
	operationId: string
	onClose: () => void
	// `choose`: a first Moyen, or one to create. `change`: « Changer de moyen ».
	mode?: 'change' | 'choose'
}

// The Moyen bottom sheet (maquettes 04 to 08, 13). Steps swap inside one
// `BottomSheet`, never two stacked sheets (RN's "two Modals" trap, see BottomSheet).
export function ChangeAssetSheet({ visible, operationId, onClose, mode = 'change' }: Props) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const offline = useLiaisonState(true).status === 'lost' // Inside an Operation
	const [failure, setFailure] = useState<JoinFailure | null>(null)
	const [pendingAsset, setPendingAsset] = useState<AvailableAsset | null>(null) // to confirm
	const [creating, setCreating] = useState(false) // « Créer mon moyen »

	const listQuery = trpc.assignment.listAvailableAssetsForChange.queryOptions(
		{ operationId },
		{ enabled: visible },
	)
	const { data: available, isPending, error: listError } = useQuery(listQuery)
	const changeAsset = useMutation(
		trpc.assignment.changeMine.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.assignment.myCurrent.queryKey({ operationId }),
				})
				handleClose()
			},
		}),
	)

	function handleClose() {
		setPendingAsset(null)
		setCreating(false)
		setFailure(null)
		onClose()
	}

	function handleConfirm() {
		if (!pendingAsset) return
		setFailure(null)
		if (offline) return setFailure('offline')
		changeAsset.mutate(
			{ operationId, assetId: pendingAsset.id },
			{ onError: (error) => setFailure(classifyJoinFailure(error)) },
		)
	}

	// Back to the list, read again: the Moyen that was refused has left it.
	function chooseAnother() {
		setPendingAsset(null)
		setFailure(null)
		queryClient.invalidateQueries({ queryKey: listQuery.queryKey })
	}

	const emptyKey = listError
		? FEEDBACK_KEYS[mode][classifyListFailure(listError)]
		: 'field.changeAsset.empty'
	const isEmpty = !!listError || (available ?? []).length === 0
	const showCreate = mode === 'choose' && !creating && !pendingAsset && !isPending
	const create = <CreateMyAssetButton empty={isEmpty} onPress={() => setCreating(true)} />
	return (
		<BottomSheet visible={visible} onClose={handleClose} footer={showCreate ? create : null}>
			{creating ? (
				<CreateMyAssetView
					operationId={operationId}
					onBack={() => setCreating(false)}
					onClose={handleClose}
					onCreated={handleClose}
				/>
			) : pendingAsset ? (
				<ChangeAssetConfirmStep
					mode={mode}
					asset={pendingAsset}
					failure={failure}
					isPending={changeAsset.isPending}
					onConfirm={handleConfirm}
					onCancel={() => setPendingAsset(null)}
					onChooseAnother={chooseAnother}
					onClose={handleClose}
				/>
			) : (
				<AvailableAssetListStep
					mode={mode}
					assets={available ?? []}
					isPending={isPending}
					emptyText={isEmpty ? t(emptyKey) : null}
					onSelect={setPendingAsset}
					onClose={handleClose}
				/>
			)}
		</BottomSheet>
	)
}
