import { checkDatabaseReadiness, closePool } from '../config/database.js';
import { getMigrationStatus, loadMigrationFiles, runPendingMigrations } from '../utils/migrationRunner.js';
import { runBaselineSeeds } from '../utils/seedRunner.js';
import { writeCleanInstallSql } from '../utils/generateInstallSql.js';

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'status';

  try {
    if (command === 'export-sql') {
      const output = await writeCleanInstallSql();
      console.log(`Generated clean-install SQL export at: ${output}`);
      return;
    }

    if (command === 'status') {
      const files = await loadMigrationFiles();
      const readiness = await checkDatabaseReadiness(files.length);
      const migrationStatus = await getMigrationStatus();
      console.log('Database readiness:', readiness);
      console.log('Migration status:', migrationStatus);
      return;
    }

    if (command === 'migrate') {
      const summary = await runPendingMigrations();
      for (const line of summary.logs) {
        console.log(line);
      }
      return;
    }

    if (command === 'seed') {
      const summary = await runBaselineSeeds();
      for (const line of summary.logs) {
        console.log(line);
      }
      return;
    }

    console.error(`Unknown db command: ${command}. Use: status | migrate | seed | export-sql`);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

main().catch((err) => {
  console.error('[DB CLI Error]', err instanceof Error ? err.message : err);
  process.exit(1);
});
