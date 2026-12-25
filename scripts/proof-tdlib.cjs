'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { getTdjson, getTdlibInfo } = require('prebuilt-tdlib');
const tdl = require('tdl');
const Database = require('better-sqlite3');

async function main() {
  const info = getTdlibInfo();
  const tdjsonPath = getTdjson();
  if (!fs.existsSync(tdjsonPath)) {
    throw new Error(`TDLib binary does not exist at ${tdjsonPath}`);
  }

  console.log(`TDLib version: ${info.version} (commit ${info.commit})`);
  console.log(`TDLib binary path: ${tdjsonPath}`);

  tdl.configure({ tdjson: tdjsonPath, verbosityLevel: 0 });
  const versionOption = tdl.execute({ _: 'getOption', name: 'version' });
  console.log(`TDLib execute version check: ${JSON.stringify(versionOption)}`);

  const client = tdl.createBareClient();
  const authState = await client.invoke({ _: 'getAuthorizationState' });
  console.log(`Initial authorization state: ${authState._}`);
  if (authState._ !== 'authorizationStateWaitTdlibParameters') {
    await client.close();
    throw new Error(`Unexpected initial state: ${authState._}`);
  }
  await client.close();

  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const row = db.prepare('SELECT sqlite_version() AS version').get();
  db.close();
  console.log(`SQLite version: ${row.version}`);

  const unpackedHint = path.normalize(tdjsonPath);
  console.log(`Resolved binary check OK (${unpackedHint})`);
  process.exit(0);
}

main().catch((err) => {
  console.error('TDLib/SQLite proof failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
