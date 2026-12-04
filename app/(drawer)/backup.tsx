import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { confirmDestructive, showMessage } from '@/components/dialogs';
import { SecondaryButton } from '@/components/form';
import { Badge, Card, Icon, Row, ScrollScreen, Txt } from '@/components/ui';
import { BackupFormatError } from '@/domain/backup';
import { useFormat } from '@/i18n';
import { pickBackup, restoreBackup, shareBackup, shareCsv } from '@/lib/backupFiles';
import { captureError } from '@/lib/sentry';

export default function BackupScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      if (e instanceof BackupFormatError) showMessage(t(`errors.${e.message}`));
      else {
        captureError(e);
        showMessage(t('errors.generic'));
      }
    } finally {
      setBusy(false);
    }
  }

  const restore = () =>
    run(async () => {
      const backup = await pickBackup();
      if (!backup) return;
      const date = f.longDate(backup.exportedAt.slice(0, 10));
      const ok = await confirmDestructive(
        t('backup.importConfirmTitle'),
        t('backup.importConfirmMessage', { date }),
        t('backup.importJson'),
      );
      if (!ok) return;
      restoreBackup(backup);
      showMessage(t('backup.importDone'));
    });

  return (
    <ScrollScreen bottomInset={32}>
      <Card>
        <Row>
          <Icon name="phone-portrait-outline" size={22} tone="income" />
          <Txt $variant="heading" $flex>
            {t('backup.offlineTitle')}
          </Txt>
        </Row>
        <Txt>{t('backup.offlineText')}</Txt>
      </Card>

      <Card>
        <Txt>{t('backup.exportJsonHint')}</Txt>
        <SecondaryButton
          title={t('backup.exportJson')}
          icon="download-outline"
          onPress={() => run(shareBackup)}
        />
        <Txt>{t('backup.importJsonHint')}</Txt>
        <SecondaryButton title={t('backup.importJson')} icon="push-outline" onPress={restore} />
      </Card>

      <Card>
        <Txt>{t('ofx.hint')}</Txt>
        <SecondaryButton
          title={t('ofx.title')}
          icon="document-text-outline"
          onPress={() => router.push('/import/ofx')}
        />
      </Card>

      <Card>
        <Txt>{t('backup.exportCsvHint')}</Txt>
        <SecondaryButton
          title={t('backup.exportCsv')}
          icon="grid-outline"
          onPress={() => run(() => shareCsv(t('backup.csvHeaders')))}
        />
      </Card>

      <Card>
        <Row>
          <Icon name="cloud-outline" size={22} tone="textSecondary" />
          <Txt $variant="heading" $flex>
            {t('backup.cloudTitle')}
          </Txt>
          <Badge>{t('common.soon')}</Badge>
        </Row>
        <Txt>{t('backup.cloudText')}</Txt>
      </Card>

      {busy ? <ActivityIndicator /> : null}
    </ScrollScreen>
  );
}
