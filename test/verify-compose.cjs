// Ejecutar con Docker activo: node test/verify-compose.cjs
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const project = `aguafix-check-${randomUUID()}`;
const env = { ...process.env, AGUAFIX_IMAGE: 'aguafix-iii-local:check', DOCKER_USER: 'local',
  DB_USERNAME: 'check', DB_PASSWORD: randomUUID(), DB_NAME: 'check', JWT_SECRET: randomUUID()+randomUUID(),
  AWS_REGION: 'us-east-1', AWS_S3_BUCKET: 'local-check', MAIL_HOST: 'localhost', MAIL_USER: 'check',
  MAIL_PASSWORD: 'local-only', MAIL_FROM: 'check@example.invalid', MAINTENANCE_EMAIL: 'check@example.invalid',
  AGUAFIX_HOST_PORT: '0', APP_VERSION: '3.0.0-compose-check' };
const docker = (...args) => execFileSync('docker', args, { env, encoding: 'utf8', stdio: ['ignore','pipe','pipe'] });
const compose = (...args) => docker('compose', '-p', project, '-f', 'compose.prod.yaml', ...args);
async function main() {
  try {
    compose('config', '--quiet');
    docker('build', '-t', env.AGUAFIX_IMAGE, '.');
    compose('up', '-d', '--wait', '--wait-timeout', '180');
    const endpoint = () => `http://${compose('port','api','3000').trim()}`;
    const root = await fetch(`${endpoint()}/`);
    assert.equal(root.status, 200);
    assert.deepEqual(await root.json(), { service: 'AguaFix API', status: 'ok', version: env.APP_VERSION, message: 'AguaFix III en produccion' });
    const db = JSON.parse(docker('inspect', compose('ps','-q','db').trim()))[0];
    assert.equal(Object.keys(db.HostConfig.PortBindings || {}).length, 0, 'DB no publica puertos');
    const migrations = compose('exec','-T','db','psql','-U','check','-d','check','-Atc','SELECT count(*) FROM migrations').trim();
    assert.equal(migrations, '2');
    const account = { name: 'Persistencia Compose', email: `${randomUUID()}@example.invalid`, password: randomUUID() };
    const registered = await fetch(`${endpoint()}/auth/register`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(account) });
    assert.equal(registered.status, 201);
    const user = await registered.json();
    compose('up','-d','--no-deps','--force-recreate','--wait','--wait-timeout','180','api');
    const login = await fetch(`${endpoint()}/auth/login`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(account) });
    assert.equal(login.status, 201);
    const session = await login.json();
    assert.equal(session.id, user.id);
    assert.ok(session.accessToken);
    // Simulate a new release and recovery without dropping the database volume.
    const previousVersion = env.APP_VERSION;
    env.APP_VERSION = 'deployment-sha-check';
    compose('up','-d','--no-deps','--force-recreate','--wait','--wait-timeout','180','api');
    assert.equal((await (await fetch(`${endpoint()}/`)).json()).version, env.APP_VERSION);
    env.APP_VERSION = previousVersion;
    compose('up','-d','--no-deps','--force-recreate','--wait','--wait-timeout','180','api');
    assert.equal((await (await fetch(`${endpoint()}/`)).json()).version, previousVersion);
    const recovered = await fetch(`${endpoint()}/auth/login`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(account) });
    assert.equal(recovered.status, 201);
    assert.equal((await recovered.json()).id, user.id);
    const after = JSON.parse(docker('inspect', compose('ps','-q','db').trim()))[0];
    assert.equal(after.Mounts[0].Name, db.Mounts[0].Name);
    console.log('OK: GET /, dos migraciones, DB sin puertos, login tras recrear API y recuperar version previa, mismo volumen.');
  } finally {
    // Solo elimina el proyecto aleatorio creado por esta prueba.
    compose('down','--volumes','--remove-orphans');
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
