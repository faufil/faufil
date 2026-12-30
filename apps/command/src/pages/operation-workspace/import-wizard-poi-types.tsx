import {
	type ParsedPointFeature,
	countAttributeValues,
	listCandidateAttributeKeys,
} from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'

interface TypeOption {
	id: string
	name: string
}

function TypeSelect({
	poiTypes,
	value,
	onChange,
	className,
	label,
}: {
	poiTypes: TypeOption[]
	value: string
	onChange: (value: string) => void
	className?: string
	label?: string
}) {
	return (
		<Select
			className={className}
			aria-label={label}
			value={value}
			onChange={(event) => onChange(event.target.value)}
		>
			{poiTypes.map((poiType) => (
				<option key={poiType.id} value={poiType.id}>
					{poiType.name}
				</option>
			))}
		</Select>
	)
}

// Design 3d: the POI Type of each imported point, by the value of one attribute, or one
// Type for every point when no attribute is chosen (the first Type unless changed).
export function PoiTypeMapping({
	points,
	poiTypes,
	attributeKey,
	onAttributeKeyChange,
	typeByValue,
	onTypeByValueChange,
	allPointsTypeId,
	onAllPointsTypeIdChange,
}: {
	points: ParsedPointFeature[]
	poiTypes: TypeOption[]
	attributeKey: string | null
	onAttributeKeyChange: (key: string | null) => void
	typeByValue: Record<string, string>
	onTypeByValueChange: (next: Record<string, string>) => void
	allPointsTypeId: string
	onAllPointsTypeIdChange: (id: string) => void
}) {
	const { t } = useTranslation()
	const prefix = 'workspace.imports.wizard'
	return (
		<div className="flex flex-col gap-2 rounded-lg border p-3">
			<Label htmlFor="wizard-attribute">{t(`${prefix}.attributeMapping`)}</Label>
			<Select
				id="wizard-attribute"
				value={attributeKey ?? ''}
				onChange={(event) => onAttributeKeyChange(event.target.value || null)}
			>
				<option value="">{t(`${prefix}.attributeNone`)}</option>
				{listCandidateAttributeKeys(points).map((key) => (
					<option key={key} value={key}>
						{key}
					</option>
				))}
			</Select>
			{attributeKey ? (
				<>
					{countAttributeValues(points, attributeKey).map(({ value, count }) => (
						<div key={value} className="flex items-center justify-between gap-2 text-sm">
							<span className="truncate">
								{value} · {t(`${prefix}.objectCount`, { count })}
							</span>
							<TypeSelect
								className="w-40"
								poiTypes={poiTypes}
								value={typeByValue[value] ?? poiTypes[0]?.id ?? ''}
								onChange={(id) => onTypeByValueChange({ ...typeByValue, [value]: id })}
							/>
						</div>
					))}
					<p className="text-xs text-muted-foreground">{t(`${prefix}.attributeMappingHelp`)}</p>
				</>
			) : (
				<div className="flex items-center justify-between gap-2 text-sm">
					<span>{t(`${prefix}.allPointsType`)}</span>
					<TypeSelect
						className="w-40"
						label={t(`${prefix}.allPointsType`)}
						poiTypes={poiTypes}
						value={allPointsTypeId}
						onChange={onAllPointsTypeIdChange}
					/>
				</div>
			)}
		</div>
	)
}
