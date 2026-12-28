// Shared caps for free-text input, previously unbounded and redeclared
// per schema: a 100,000-character POI/Operation name, message body, or Journal
// entry was accepted and stored as-is (reproduced by probe).

// A short, single-line field — a name or a search query. No legitimate one
// needs more than this.
export const MAX_SHORT_TEXT_LENGTH = 200

// A longer free-text body — a Message or a Journal entry.
export const MAX_LONG_TEXT_LENGTH = 10_000
