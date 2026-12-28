// A temporary Moyen's name (its person's) also lives in the Messages that
// joined it as their place or mention it with `@`. When `renameTemporaryAssets` replaces the
// name, it is replaced there too: in the place, in the text of the mentions that target it,
// and in the place's label when the Message took it as its text.

import {
	type MessageLocation,
	type MessageMention,
	isMessageLocationLabel,
	messageLocationLabel,
	renameMentionedAsset,
} from '@faufil/domain'
import { and, eq, or, sql } from 'drizzle-orm'

import { messages } from './schema'
import type { Transaction } from './temporary-asset-rename'

interface MessageContent {
	text: string
	location: MessageLocation | null
	mentions: MessageMention[]
}

// Pure, so the rewrite is tested without a database.
export function renameAssetInMessage(
	message: MessageContent,
	assetId: string,
	newName: string,
): MessageContent {
	const { location } = message
	if (location?.kind === 'asset' && location.id === assetId) {
		const renamed = { ...location, name: newName }
		if (isMessageLocationLabel(message.text, location)) {
			return { ...message, text: messageLocationLabel(renamed), location: renamed }
		}
		const mentioned = renameMentionedAsset(message.text, message.mentions, assetId, newName)
		return { ...mentioned, location: renamed }
	}
	return { location, ...renameMentionedAsset(message.text, message.mentions, assetId, newName) }
}

export async function rewriteMessages(
	tx: Transaction,
	operationId: string,
	assetId: string,
	newName: string,
): Promise<void> {
	const rows = await tx
		.select({
			id: messages.id,
			text: messages.text,
			location: messages.location,
			mentions: messages.mentions,
		})
		.from(messages)
		.where(
			and(
				eq(messages.operationId, operationId),
				or(
					sql`${messages.location} @> ${JSON.stringify({ kind: 'asset', id: assetId })}::jsonb`,
					sql`${messages.mentions} @> ${JSON.stringify([{ assetId }])}::jsonb`,
				),
			),
		)
	for (const row of rows) {
		const renamed = renameAssetInMessage(row, assetId, newName)
		await tx.update(messages).set(renamed).where(eq(messages.id, row.id))
	}
}
