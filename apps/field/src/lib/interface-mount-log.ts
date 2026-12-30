import { type ComponentType, createElement, useEffect } from 'react'

import { logDiagnosticEvent } from './diagnostic-log'

// A field log once showed every line written twice after a reopen, with no unmount
// of the first interface. These lines tell the two possible causes apart the next
// time: the same runtime part with "2 en cours" means a second React tree in the same
// JavaScript runtime; a different runtime part means a second runtime in the process.
const runtimeId = Math.random().toString(36).slice(2, 6)
let mountedCount = 0
let mountSeq = 0

// Returns the cleanup for the root component's mount effect.
export function logInterfaceMount(): () => void {
	mountSeq += 1
	mountedCount += 1
	const label = `${runtimeId}-${mountSeq}`
	logDiagnosticEvent(
		mountedCount > 1 ? 'warn' : 'info',
		`Interface : montée (${label}, ${mountedCount} en cours)`,
	)
	return () => {
		mountedCount -= 1
		logDiagnosticEvent('info', `Interface : démontée (${label}, ${mountedCount} en cours)`)
	}
}

export function withInterfaceMountLog<P extends object>(Root: ComponentType<P>): ComponentType<P> {
	return function LoggedRoot(props: P) {
		useEffect(() => logInterfaceMount(), [])
		return createElement(Root, props)
	}
}
