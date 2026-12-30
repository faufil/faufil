import { type ComponentType, createElement, useEffect } from 'react'

import { sdkInterfaceLifecycle } from './transistorsoft-provider'

// Wraps the root component: its unmount, then its next mount in the same process, is the
// destroyed-and-recreated screen after which the location SDK needs `ready()` again.
export function withSdkReattach<P extends object>(Root: ComponentType<P>): ComponentType<P> {
	return function SdkReattachRoot(props: P) {
		useEffect(() => {
			sdkInterfaceLifecycle.mounted()
			return sdkInterfaceLifecycle.unmounted
		}, [])
		return createElement(Root, props)
	}
}
