// Production version of the polyfill trio validated by the throwaway
// spike (docs/research/rn-sse-new-arch-spike.md). tRPC's own docs
// (httpSubscriptionLink) document this exact set as required for React
// Native, since RN has never shipped a native `EventSource`,
// `ReadableStream`/`TransformStream`, or a spec-complete `AsyncIterator` —
// see docs/research/rn-sse-feasibility.md §1-2 for the primary-source
// citations (tRPC docs + facebook/react-native#27741).
//
// Must be imported before trpc.ts constructs its client — polyfills are
// registered on `globalThis` here, guarded so a future RN/Hermes version
// that ships these natively doesn't get clobbered.

import '@azure/core-asynciterator-polyfill'
import { ReadableStream, TransformStream } from 'web-streams-polyfill'

// biome-ignore lint/suspicious/noExplicitAny: polyfill assignment onto globalThis, no existing type covers this
const g = globalThis as any
g.ReadableStream = g.ReadableStream || ReadableStream
g.TransformStream = g.TransformStream || TransformStream
