import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Fab } from '@/components/Fab';
import { Badge, Icon, ListRow, Row, Screen, ScrollScreen, SectionTitle } from '@/components/ui';
import { useCategories } from '@/db/queries';

export default function CategoriesScreen() {
  const { t } = useTranslation();
  const { data } = useCategories();
  const sections = [
    { title: t('nav.income'), kind: 'INCOME' as const },
    { title: t('nav.expenses'), kind: 'EXPENSE' as const },
  ];

  return (
    <Screen>
      <ScrollScreen>
        {sections.map((s) => (
          <Row key={s.kind} style={{ flexDirection: 'column', alignItems: 'stretch' }} $gap={0}>
            <SectionTitle>{s.title}</SectionTitle>
            {(data ?? [])
              .filter((c) => c.kind === s.kind)
              .map((c) => (
                <ListRow
                  key={c.id}
                  icon={c.icon ?? 'pricetag'}
                  iconColor={c.color}
                  title={c.name}
                  onPress={() => router.push(`/category/${c.id}`)}
                  right={
                    <Row>
                      {c.isDefault ? <Badge>{t('category.default')}</Badge> : null}
                      <Icon name="chevron-forward" size={16} tone="textSecondary" />
                    </Row>
                  }
                />
              ))}
          </Row>
        ))}
      </ScrollScreen>
      <Fab onPress={() => router.push('/category/new')} />
    </Screen>
  );
}
