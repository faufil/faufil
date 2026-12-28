import type { IconName } from '@faufil/domain'
import { MapPin, Search } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native'

import { filterPoiTypes } from '../lib/add-poi-sheet'
import { resolveIconColor } from '../lib/contrast-color'
import { ICON_COMPONENTS } from '../lib/icons'
import type { PoiTypeOption } from '../lib/poi-creation-flow'
import { fontFamily, radius, themedStyles, useTheme } from '../theme'
import { Text, TextInput } from './Text'

export type ListedPoiType = PoiTypeOption & { icon: IconName }
const ROW_HEIGHT = 56

// Every type of the Operation, with a search field (planche 6). An Operation can
// have hundreds: the rows are a virtualised list of fixed height, and the sheet that holds
// it must not wrap it in a ScrollView (`MapSheet scrollable={false}`).
export function PoiTypeList({
	poiTypes,
	onSelect,
}: {
	poiTypes: ListedPoiType[]
	onSelect: (poiType: ListedPoiType) => void
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const [query, setQuery] = useState('')
	const shown = useMemo(() => filterPoiTypes(poiTypes, query), [poiTypes, query])
	return (
		<>
			<View style={styles.search}>
				<Search size={20} color={colors.mutedIcon} />
				<TextInput
					style={styles.searchInput}
					value={query}
					onChangeText={setQuery}
					placeholder={t('field.addPoi.search')}
					placeholderTextColor={colors.mutedForeground}
					accessibilityLabel={t('field.addPoi.search')}
					autoCorrect={false}
					returnKeyType="search"
				/>
			</View>
			<FlatList
				style={styles.list}
				data={shown}
				keyExtractor={(poiType) => poiType.id}
				keyboardShouldPersistTaps="handled"
				initialNumToRender={12}
				getItemLayout={(_data, index) => ({
					length: ROW_HEIGHT,
					offset: ROW_HEIGHT * index,
					index,
				})}
				ListEmptyComponent={<Text style={styles.empty}>{t('field.addPoi.noMatch')}</Text>}
				renderItem={({ item }) => <TypeRow poiType={item} onPress={() => onSelect(item)} />}
			/>
		</>
	)
}

function TypeRow({ poiType, onPress }: { poiType: ListedPoiType; onPress: () => void }) {
	const styles = useStyles()
	const { t } = useTranslation()
	const Icon = ICON_COMPONENTS[poiType.icon] ?? MapPin
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={poiType.name}
		>
			<View style={[styles.swatch, { backgroundColor: poiType.color }]}>
				<Icon size={18} color={resolveIconColor(poiType.color)} />
			</View>
			<Text style={styles.rowLabel} numberOfLines={1}>
				{poiType.name}
			</Text>
			{/* The type's own danger default, seen before the choice. */}
			{poiType.dangerous ? (
				<Text style={styles.danger}>{t('field.map.typeDangerBadge')}</Text>
			) : null}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	search: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		minHeight: 48,
		paddingHorizontal: 14,
		borderWidth: 1,
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
	},
	searchInput: { flex: 1, fontSize: 16, color: colors.foreground, paddingVertical: 10 },
	list: { flexShrink: 1 },
	row: {
		height: ROW_HEIGHT,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	swatch: {
		width: 36,
		height: 36,
		borderRadius: 18,
		alignItems: 'center',
		justifyContent: 'center',
	},
	rowLabel: { flex: 1, fontSize: 16, color: colors.foreground },
	danger: {
		fontSize: 14,
		color: colors.dangerText,
		fontFamily: fontFamily.semibold,
	},
	empty: { fontSize: 15, color: colors.mutedText, paddingVertical: 16 },
}))
