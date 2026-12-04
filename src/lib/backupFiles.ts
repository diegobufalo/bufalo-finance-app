import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { exportData, importData, transactionsForCsv } from '@/db/backup';
import { buildBackup, type Backup, parseBackup, transactionsToCsv } from '@/domain/backup';
import { todayISO } from '@/domain/dates';
import { decodeOfx, type OfxStatement, parseOfx } from '@/domain/ofx';

async function shareText(name: string, content: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}

/** Gera o backup completo em JSON e abre o compartilhamento do sistema. */
export async function shareBackup() {
  const backup = buildBackup(exportData());
  await shareText(`bufalo-finance-${todayISO()}.json`, JSON.stringify(backup), 'application/json');
}

/** Gera o CSV dos lançamentos e abre o compartilhamento do sistema. */
export async function shareCsv(headerLine: string) {
  const csv = transactionsToCsv(transactionsForCsv(), headerLine.split(','));
  await shareText(`bufalo-finance-${todayISO()}.csv`, '﻿' + csv, 'text/csv');
}

/** Abre o seletor de arquivos e valida o backup escolhido; null se o usuário cancelar. */
export async function pickBackup(): Promise<Backup | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', '*/*'] });
  if (picked.canceled) return null;
  return parseBackup(await picked.result.text());
}

export function restoreBackup(backup: Backup) {
  importData(backup.data);
}

/** Abre o seletor de arquivos e lê um extrato OFX; null se o usuário cancelar. */
export async function pickOfx(): Promise<OfxStatement | null> {
  const picked = await File.pickFileAsync({
    mimeTypes: ['application/x-ofx', 'application/ofx', '*/*'],
  });
  if (picked.canceled) return null;
  return parseOfx(decodeOfx(await picked.result.bytes()));
}
