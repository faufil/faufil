import {
	asc,
	authMembers,
	authOrganizations,
	db,
	deviceRegistrations,
	eq,
	instanceManagers,
	operationAlertResponders,
	operationMembers,
	operations,
	organizations,
	sessions,
	trackers,
	userFlags,
	users,
} from '@faufil/db'

import { linkedBeaconsField } from './linked-beacons'
import { phoneNumberFields } from './profile-phone'

// « Mes données » JSON, own rows only. No password, token, 2FA/Tracker secret, push address.

export async function profileJson(userId: string): Promise<string | null> {
	const [user] = await db
		.select({
			name: users.name,
			email: users.email,
			emailVerified: users.emailVerified,
			twoFactorEnabled: users.twoFactorEnabled,
			createdAt: users.createdAt,
			updatedAt: users.updatedAt,
			experimental: userFlags.experimental,
		})
		.from(users)
		.leftJoin(userFlags, eq(userFlags.userId, users.id))
		.where(eq(users.id, userId))
	if (!user) return null
	return json({
		nom: user.name,
		email: user.email,
		emailVerifie: user.emailVerified,
		doubleAuthentification: user.twoFactorEnabled === true,
		fonctionsEnTest: user.experimental === true,
		compteCree: user.createdAt,
		compteModifie: user.updatedAt,
		...(await phoneNumberFields(userId)),
	})
}

export async function membershipsJson(userId: string): Promise<string> {
	const [organizationRows, operationRows, responderRows, managerRows] = await Promise.all([
		db
			.select({
				organization: authOrganizations.name,
				role: authMembers.organizationRole,
				status: authMembers.membershipStatus,
				since: authMembers.createdAt,
			})
			.from(authMembers)
			.innerJoin(authOrganizations, eq(authOrganizations.id, authMembers.organizationId))
			.where(eq(authMembers.userId, userId))
			.orderBy(asc(authMembers.createdAt)),
		db
			.select({
				operation: operations.name,
				role: operationMembers.role,
				organization: organizations.name,
				since: operationMembers.createdAt,
				updatedAt: operationMembers.updatedAt,
			})
			.from(operationMembers)
			.innerJoin(operations, eq(operations.id, operationMembers.operationId))
			.leftJoin(organizations, eq(organizations.id, operationMembers.organizationId))
			.where(eq(operationMembers.userId, userId))
			.orderBy(asc(operationMembers.createdAt)),
		db
			.select({ operation: operations.name, since: operationAlertResponders.addedAt })
			.from(operationAlertResponders)
			.innerJoin(operations, eq(operations.id, operationAlertResponders.operationId))
			.where(eq(operationAlertResponders.userId, userId))
			.orderBy(asc(operationAlertResponders.addedAt)),
		db
			.select({ since: instanceManagers.grantedAt })
			.from(instanceManagers)
			.where(eq(instanceManagers.userId, userId)),
	])
	return json({
		organisations: organizationRows.map((row) => ({
			organisation: row.organization,
			role: row.role,
			statut: row.status,
			depuis: row.since,
		})),
		operations: operationRows.map((row) => ({
			operation: row.operation,
			role: row.role,
			organisationDeReference: row.organization,
			depuis: row.since,
			modifie: row.updatedAt,
		})),
		intervenantAlertes: responderRows.map((row) => ({
			operation: row.operation,
			depuis: row.since,
		})),
		gestionnaireInstance: managerRows[0] ? { depuis: managerRows[0].since } : null,
	})
}

export async function devicesJson(userId: string): Promise<string> {
	const [sessionRows, deviceRows, trackerRows] = await Promise.all([
		db
			.select({
				createdAt: sessions.createdAt,
				updatedAt: sessions.updatedAt,
				expiresAt: sessions.expiresAt,
				ipAddress: sessions.ipAddress,
				userAgent: sessions.userAgent,
			})
			.from(sessions)
			.where(eq(sessions.userId, userId))
			.orderBy(asc(sessions.createdAt)),
		db
			.select({
				platform: deviceRegistrations.platform,
				channel: deviceRegistrations.channel,
				deviceModel: deviceRegistrations.deviceModel,
				osVersion: deviceRegistrations.osVersion,
				appVersion: deviceRegistrations.appVersion,
				criticalGranted: deviceRegistrations.criticalGranted,
				createdAt: deviceRegistrations.createdAt,
				lastSeenAt: deviceRegistrations.lastSeenAt,
			})
			.from(deviceRegistrations)
			.where(eq(deviceRegistrations.userId, userId))
			.orderBy(asc(deviceRegistrations.createdAt)),
		db
			.select({
				operation: operations.name,
				kind: trackers.kind,
				label: trackers.label,
				batteryLevel: trackers.batteryLevel,
				createdAt: trackers.createdAt,
				lastSeenAt: trackers.lastSeenAt,
				endedAt: trackers.endedAt,
			})
			.from(trackers)
			.innerJoin(operations, eq(operations.id, trackers.operationId))
			.where(eq(trackers.userId, userId))
			.orderBy(asc(trackers.createdAt)),
	])
	return json({
		sessions: sessionRows.map((row) => ({
			ouverte: row.createdAt,
			derniereActivite: row.updatedAt,
			expire: row.expiresAt,
			adresseIp: row.ipAddress,
			navigateurOuApp: row.userAgent,
		})),
		appareils: deviceRows.map((row) => ({
			systeme: row.platform,
			canalNotifications: row.channel,
			modele: row.deviceModel,
			versionSysteme: row.osVersion,
			versionApp: row.appVersion,
			alertesCritiquesAutorisees: row.criticalGranted,
			enregistre: row.createdAt,
			vuLe: row.lastSeenAt,
		})),
		balises: trackerRows.map((row) => ({
			operation: row.operation,
			type: row.kind,
			nom: row.label,
			batterie: row.batteryLevel,
			creee: row.createdAt,
			vueLe: row.lastSeenAt,
			fin: row.endedAt,
		})),
		...(await linkedBeaconsField(userId)),
	})
}

function json(value: unknown): string {
	return `${JSON.stringify(value, null, 2)}\n`
}
