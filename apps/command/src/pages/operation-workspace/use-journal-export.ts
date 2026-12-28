import type { LogEntryFilter } from '@faufil/domain'
// The Journal's export, rendered entirely client-side: the
// server (`logEntry.exportEntries`) only renders the full, filtered, role-gated entry list and
// traces the request — it never produces a file. Shared by the desktop menu and the
// phone's export window.
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { authClient } from '@/lib/auth-client'
import { useTRPC } from '@/lib/trpc'

import {
	buildJournalCsv,
	buildJournalExportFilename,
	buildJournalExportRows,
	buildJournalXlsx,
	describeAppliedFilters,
	describeExportPeriod,
	downloadBlob,
} from './journal-export'
import { buildJournalPdf, buildJournalPdfRows } from './journal-export-pdf'
import type { JournalFilterState } from './journal-filter'

export type ExportFormat = 'csv' | 'xlsx' | 'pdf'

export const EXPORT_FORMATS: readonly ExportFormat[] = ['csv', 'xlsx', 'pdf']

const CSV_MIME = 'text/csv;charset=utf-8'
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export interface JournalExportInput {
	operationId: string
	// The already-translated wire filter (`toLogEntryFilter`)
	// — sent to the server as-is, `undefined` for an unfiltered export.
	filter: LogEntryFilter | undefined
	// The UI's own filter state, needed only for the XLSX metadata sheet's
	// human-readable summaries (`describeAppliedFilters`/`describeExportPeriod`
	// read individual axes `toLogEntryFilter` has already flattened away).
	filterState: JournalFilterState
	query: string
	locale: string
}

export function useJournalExport({
	operationId,
	filter,
	filterState,
	query,
	locale,
}: JournalExportInput) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: session } = authClient.useSession()
	// Same query keys workspace-context.tsx already holds open for the map/tabs
	// chrome — react-query dedups on the key, so this never issues a second
	// network request for data the workspace already has in cache.
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const { data: organizations } = useQuery(
		trpc.operation.organizations.queryOptions({ id: operationId }),
	)
	const [pendingFormat, setPendingFormat] = useState<ExportFormat | null>(null)
	const exportEntries = useMutation(trpc.logEntry.exportEntries.mutationOptions())

	async function handleExport(format: ExportFormat) {
		setPendingFormat(format)
		try {
			const entries = await exportEntries.mutateAsync({ operationId, filter, format })
			const headers = {
				timestamp: t('workspace.journal.export.columnTimestamp'),
				receivedAt: t('workspace.journal.export.columnReceivedAt'),
				kind: t('workspace.journal.export.columnKind'),
				level: t('workspace.journal.export.columnLevel'),
				author: t('workspace.journal.export.columnAuthor'),
				target: t('workspace.journal.export.columnTarget'),
				content: t('workspace.journal.export.columnContent'),
			}
			const anonymizedLabel = t('workspace.journal.export.anonymizedAuthor')
			const rows = buildJournalExportRows(entries, headers, anonymizedLabel)
			const filename = buildJournalExportFilename(
				operation?.name ?? '',
				format,
				filter !== undefined,
				new Date(),
			)

			if (format === 'csv') {
				downloadBlob(filename, new Blob([buildJournalCsv(rows)], { type: CSV_MIME }))
				return
			}

			// The six identification/filter fields both XLSX (its "Export" sheet)
			// and PDF (its header block) render — assembled once as `[label, value]`
			// pairs so neither format re-derives the same six `t(...)` calls in a
			// differently-shaped object.
			const metaFields: Array<[label: string, value: string]> = [
				[t('workspace.journal.export.metaOperation'), operation?.name ?? ''],
				[
					t('workspace.journal.export.metaOrganizations'),
					organizations?.map((org) => org.name).join(', ') ?? '',
				],
				[
					t('workspace.journal.export.metaPeriod'),
					describeExportPeriod(
						filterState.from,
						filterState.to,
						t('workspace.journal.export.metaPeriodAll'),
						locale,
					),
				],
				[t('workspace.journal.export.metaAuthor'), session?.user.name ?? ''],
				[t('workspace.journal.export.metaDate'), new Date().toLocaleString(locale)],
				[
					t('workspace.journal.export.metaFilters'),
					describeAppliedFilters(filterState, query, t, locale),
				],
			]

			if (format === 'xlsx') {
				// Lazy-loaded inside buildJournalXlsx: `xlsx` never enters the
				// workspace's initial bundle, only the chunk fetched the first time
				// someone actually exports.
				const buffer = await buildJournalXlsx(rows, metaFields, {
					journal: t('workspace.journal.export.sheetJournal'),
					meta: t('workspace.journal.export.sheetMeta'),
				})
				downloadBlob(filename, new Blob([buffer], { type: XLSX_MIME }))
				return
			}

			// PDF — a document meant to be read and classed, not
			// the CSV/XLSX's "données pures": kind/level render translated, the
			// timestamp renders locale-formatted.
			const pdfRows = buildJournalPdfRows(
				entries,
				{
					kind: (kind) => t(`workspace.journal.kind.${kind}`),
					level: (level) => (level ? t(`workspace.journal.level.${level}`) : ''),
				},
				anonymizedLabel,
				locale,
			)
			// Lazy-loaded inside buildJournalPdf: `jspdf`/`jspdf-autotable` never
			// enter the workspace's initial bundle, only the chunk fetched the
			// first time someone actually exports a PDF.
			const pdfBlob = await buildJournalPdf(
				[
					headers.timestamp,
					headers.kind,
					headers.level,
					headers.author,
					headers.target,
					headers.content,
				],
				pdfRows,
				{
					title: `${t('workspace.journal.export.pdfDocumentTitle')} — ${operation?.name ?? ''}`,
					metaLines: metaFields.map(([label, value]) => ({ label, value })),
					immutabilityNote: t('workspace.journal.export.pdfImmutabilityNote'),
					anonymizedNote: t('workspace.journal.export.pdfAnonymizedNote'),
					pageLabel: t('workspace.journal.export.pdfPage'),
				},
			)
			downloadBlob(filename, pdfBlob)
		} catch (error) {
			console.error('journal export failed', error)
			toast.error(t('workspace.journal.export.error'))
		} finally {
			setPendingFormat(null)
		}
	}

	return { handleExport, pendingFormat }
}
