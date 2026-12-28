import type { LayerImportInspection } from '@faufil/domain'
import { useRef, useState } from 'react'

import { inspectAddress } from '@/lib/layer-import-api'

import type { WfsLayerOption } from './wfs-layer-picker'

// What the address pasted in the import wizard says about itself. The answer of an
// older inspection is dropped when the address changed since, and a failure is silent: the
// fields stay as they are, to fill by hand.
export function useAddressInspection({
	operationId,
	initialUrl,
	onResult,
}: {
	operationId: string
	initialUrl: string
	onResult: (result: LayerImportInspection) => void
}) {
	const [layers, setLayers] = useState<WfsLayerOption[]>([])
	const [inspecting, setInspecting] = useState(false)
	// The address already inspected, and which inspection is the latest.
	const inspected = useRef(initialUrl.trim())
	const latest = useRef(0)

	async function inspect(address: string) {
		const value = address.trim()
		if (value === '' || value === inspected.current) return
		inspected.current = value
		const ticket = ++latest.current
		setInspecting(true)
		try {
			const result = await inspectAddress(operationId, value)
			if (ticket !== latest.current) return
			setLayers(result.layers)
			onResult(result)
		} catch {
			if (ticket === latest.current) setLayers([])
		} finally {
			if (ticket === latest.current) setInspecting(false)
		}
	}

	// The address is being typed: what was found for the previous one no longer applies.
	function edited(address: string) {
		if (address.trim() === inspected.current) return
		latest.current++
		setInspecting(false)
		setLayers([])
	}

	return { layers, inspecting, inspect, edited }
}
