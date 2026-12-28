// The SDK's native heartbeat cadence (`heartbeatInterval`, sdk-config.ts), in its own
// module so the headless task can pace its server requests on it without
// importing the SDK configuration.
//
// Kept at 60, not tightened to the ticket's 30s target. The vendored docs
// (`src/declarations/interfaces/Config.d.ts`) state "Android minimum interval is 60
// seconds, impossible to go faster", not confirmed on a real device.
export const HEARTBEAT_INTERVAL_SECONDS = 60
