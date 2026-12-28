// The late-report test in `asset-position-history-hypertable.integration.test.ts`
// writes a point on this past day. On a fresh database its chunk is missing, so the test
// created it, cloning the FK to `operations` while a neighbour file wrote there: deadlock
// (40P01). `warmAssetPositionHistoryChunks` creates that chunk before any test runs.
export const LATE_REPORT_CAPTURED_AT = new Date('2025-01-10T12:00:00Z')
