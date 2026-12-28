import {
	asc,
	assets,
	db,
	eq,
	messageAttachments,
	messages,
	operations,
	organizations,
	sql,
	teams,
} from '@faufil/db'
import { CSV_BOM, csvRow } from '@faufil/domain'

import type { ZipPiece } from '../operation-export/zip-stream'
import { messageLocationCell } from './message-location-cell'
import { TEMPORARY_ASSET, assetLabel } from './tables'

// messages.csv of « Mes données »: the Messages the person wrote, with their files'
// names and the place she joined.

// The audience of a Message: the whole Operation, or the Organization, Team or Moyen it
// was sent to.
const audience = sql<string>`case ${messages.targetType}
	when 'operation' then 'opération'
	when 'organization' then 'organisation : ' || (select ${organizations.name} from ${organizations} where ${organizations.id} = ${messages.targetOrganizationId})
	when 'team' then 'équipe : ' || (select ${teams.name} from ${teams} where ${teams.id} = ${messages.targetTeamId})
	else 'moyen : ' || (select ${assetLabel} from ${assets} where ${assets.id} = ${messages.targetAssetId})
end`

// The display names of the files joined to the Message, never their content.
const attachmentNames = sql<string | null>`(
	select string_agg(${messageAttachments.name}, ' | ' order by ${messageAttachments.createdAt})
	from ${messageAttachments}
	where ${messageAttachments.messageId} = ${messages.id}
		and ${messageAttachments.uploaderId} = ${messages.authorId}
		and ${messageAttachments.name} is not null
)`

// Whether the Moyen joined as the Message's place is a Moyen temporaire.
const joinedTemporaryAsset = sql<boolean>`coalesce((
	select ${assets.temporary} from ${assets}
	where ${messages.location}->>'kind' = 'asset' and ${assets.id}::text = ${messages.location}->>'id'
), false)`

export async function* messagesCsv(userId: string): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({
			operation: operations.name,
			writtenAt: messages.writtenAt,
			createdAt: messages.createdAt,
			audience,
			urgent: messages.urgent,
			text: messages.text,
			lat: messages.lat,
			lon: messages.lon,
			files: attachmentNames,
			location: messages.location,
			locationTemporary: joinedTemporaryAsset,
		})
		.from(messages)
		.innerJoin(operations, eq(operations.id, messages.operationId))
		.where(eq(messages.authorId, userId))
		.orderBy(asc(messages.createdAt), asc(messages.id))
	yield {
		file: 'messages.csv',
		data:
			CSV_BOM +
			csvRow([
				'operation',
				'ecrit',
				'recu',
				'destinataires',
				'urgent',
				'texte',
				'lat',
				'lon',
				'fichiers',
				'lieu',
			]) +
			rows
				.map((row) =>
					csvRow([
						row.operation,
						row.writtenAt,
						row.createdAt,
						row.audience,
						row.urgent ? 'oui' : 'non',
						row.text,
						row.lat,
						row.lon,
						row.files,
						messageLocationCell(row.location, row.locationTemporary ? TEMPORARY_ASSET : null),
					]),
				)
				.join(''),
	}
}
