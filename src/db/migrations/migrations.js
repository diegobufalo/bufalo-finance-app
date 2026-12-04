// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_opposite_malcolm_colcord.sql';
import m0001 from './0001_occurrences_settings.sql';
import m0002 from './0002_recurrence_auto_confirm.sql';
import m0003 from './0003_settings_hide_amounts.sql';
import m0004 from './0004_transaction_splits.sql';
import m0005 from './0005_card_invoices.sql';
import m0006 from './0006_card_installments.sql';
import m0007 from './0007_assets.sql';
import m0008 from './0008_budgets.sql';
import m0009 from './0009_goals.sql';
import m0010 from './0010_spendable_setting.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010
    }
  }
  