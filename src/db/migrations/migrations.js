// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_opposite_malcolm_colcord.sql';
import m0001 from './0001_occurrences_settings.sql';
import m0002 from './0002_recurrence_auto_confirm.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002
    }
  }
  