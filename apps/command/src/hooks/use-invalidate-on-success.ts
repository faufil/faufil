import { useQueryClient } from '@tanstack/react-query'

// The `onSuccess: () => invalidateQueries({ queryKey })` idiom, repeated at every
// mutation that only needs to refresh one list after writing. Returns a plain
// function (not memoized with useCallback: the mutation config object handed to
// `mutationOptions({ onSuccess })` is itself rebuilt every render already, same as
// before this helper existed — memoizing this one closure alone would buy nothing)
// that can be passed straight as `onSuccess`, or called from inside a richer
// `onSuccess` that needs to do more than just invalidate.
export function useInvalidateOnSuccess(queryKey: readonly unknown[]): () => void {
	const queryClient = useQueryClient()
	return () => {
		queryClient.invalidateQueries({ queryKey })
	}
}
