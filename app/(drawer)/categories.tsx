import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { Fab } from '@/components/Fab';
import { useCategories } from '@/db/queries';
import { colors, radius, spacing, typography } from '@/theme';

export default function CategoriesScreen() {
  const { data } = useCategories();

  const sections = useMemo(() => {
    const income = (data ?? []).filter((c) => c.kind === 'INCOME');
    const expense = (data ?? []).filter((c) => c.kind === 'EXPENSE');
    return [
      { title: 'Entradas', data: income },
      { title: 'Saídas', data: expense },
    ];
  }, [data]);

  return (
    <View style={styles.flex}>
      <SectionList
        style={styles.flex}
        contentContainerStyle={styles.content}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionHeader}>{section.title}</Text>
        )}
        renderItem={({ item }) => (
          <Pressable style={styles.row} onPress={() => router.push(`/category/${item.id}`)}>
            <View style={[styles.iconWrap, { backgroundColor: (item.color ?? colors.textSecondary) + '22' }]}>
              <Ionicons
                name={(item.icon as keyof typeof Ionicons.glyphMap) ?? 'pricetag'}
                size={20}
                color={item.color ?? colors.textSecondary}
              />
            </View>
            <Text style={styles.name}>{item.name}</Text>
            {item.isDefault ? <Text style={styles.badge}>padrão</Text> : null}
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </Pressable>
        )}
      />
      <Fab onPress={() => router.push('/category/new')} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 96 },
  sectionHeader: { ...typography.label, marginTop: spacing.lg, marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { ...typography.body, flex: 1 },
  badge: {
    ...typography.caption,
    color: colors.textSecondary,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
});
