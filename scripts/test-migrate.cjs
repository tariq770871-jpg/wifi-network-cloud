/** تجربة محلية معزولة لسكربت النقل — لا تلمس قاعدة الرئيسية. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRequire } = require('module');
const { pathToFileURL } = require('url');
const { spawnSync } = require('child_process');

const BACKEND = 'C:\\Users\\lenovo\\wifi-network-system\\backend';
const TEMP = path.join(os.tmpdir(), 'opencode');
const DATA_DIR = path.join(TEMP, 'wifi-cloud-test-pg');
const TARGET_ENV = path.join(TEMP, 'supabase-target-test.env');
const PORT = 55432;
const URL_TEST = `postgresql://postgres:testpass@127.0.0.1:${PORT}/wifi_cloud_test`;

const requireFromBackend = createRequire(path.join(BACKEND, 'package.json'));

(async () => {
  fs.mkdirSync(TEMP, { recursive: true });
  const resolved = requireFromBackend.resolve('embedded-postgres');
  const mod = await import(pathToFileURL(resolved).href);
  const EmbeddedPostgres = mod.default || mod.EmbeddedPostgres || mod;

  // إعادة تهيئة نظيفة بترميز UTF8 (الإعداد الافتراضي في ويندوز أخذ WIN1256).
  fs.rmSync(DATA_DIR, { recursive: true, force: true });

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'postgres',
    password: 'testpass',
    port: PORT,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onError: (msg) => console.error('[pg]', msg),
  });

  await pg.initialise();
  await pg.start();
  try {
    try {
      await pg.createDatabase('wifi_cloud_test');
    } catch (e) {
      if (!/already exists/i.test(e.message || '')) throw e;
    }

    fs.writeFileSync(TARGET_ENV, `SUPABASE_DATABASE_URL=${URL_TEST}\n`, 'utf8');

    const child = spawnSync(process.execPath, [path.join(__dirname, 'migrate-data.cjs'), TARGET_ENV, '--force'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, NODE_PATH: path.join(BACKEND, 'node_modules') },
      encoding: 'utf8',
      timeout: 600000,
    });
    process.stdout.write(child.stdout || '');
    process.stderr.write(child.stderr || '');
    if (child.status !== 0) throw new Error(`migrate-data exited with ${child.status}`);

    const { Client } = requireFromBackend('pg');
    const client = new Client({ connectionString: URL_TEST, ssl: false });
    await client.connect();
    try {
      for (const table of ['users', 'networks', 'devices', 'sites']) {
        const result = await client.query(`SELECT count(*)::int AS n FROM "${table}"`);
        console.log(`CHECK ${table}: ${result.rows[0].n}`);
      }
    } finally {
      await client.end();
    }
    console.log('TEST_OK');
  } finally {
    await pg.stop();
  }
})().catch((err) => {
  console.error('TEST_FAILED:', err.message);
  process.exit(1);
});
