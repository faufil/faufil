import type { ReactNode } from 'react'

// Left rail every non-timeTravel map tab renders its panel into: a fixed 340px. Messages
// sizes itself (messages-layout.ts) and skips this wrapper.
export function LeftPanel({ children }: { children: ReactNode }) {
	return <div className="relative w-[340px] shrink-0 overflow-hidden border-r">{children}</div>
}
