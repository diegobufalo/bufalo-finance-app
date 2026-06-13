import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { colors, radius, spacing, typography } from '@/theme';

export default function SyncScreen() {
  return (
    <Screen scroll>
      <Card style={styles.card}>
        <View style={styles.header}>
          <Ionicons name="phone-portrait-outline" size={22} color={colors.income} />
          <Text style={styles.title}>Modo offline</Text>
        </View>
        <Text style={typography.body}>
          Todos os seus dados ficam salvos apenas neste aparelho, num banco local.
          Nada é enviado para a internet.
        </Text>
      </Card>

      <Card style={styles.card}>
        <View style={styles.header}>
          <Ionicons name="logo-google" size={22} color={colors.textSecondary} />
          <Text style={styles.title}>Backup no Google Drive</Text>
          <Text style={styles.soon}>em breve</Text>
        </View>
        <Text style={typography.body}>
          Em uma próxima versão você poderá enviar um backup criptografado para o seu
          Google Drive e restaurá-lo em outro aparelho.
        </Text>
      </Card>

      <Card style={styles.card}>
        <View style={styles.header}>
          <Ionicons name="cloud-outline" size={22} color={colors.textSecondary} />
          <Text style={styles.title}>Conta na nuvem (SaaS)</Text>
          <Text style={styles.soon}>futuro</Text>
        </View>
        <Text style={typography.body}>
          Mais adiante o app poderá se conectar a um servidor para sincronizar entre
          dispositivos e habilitar recursos como Open Finance.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.heading, flex: 1 },
  soon: {
    ...typography.caption,
    color: colors.warning,
    borderColor: colors.warning,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
});
