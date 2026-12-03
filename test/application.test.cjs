const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
require('reflect-metadata');

// Arranca los módulos reales de Nest sin conectarse a cuentas externas.
require.cache[require.resolve('../dist/config/envs')] = {
  exports: { envs: {
    appVersion: '3.0.0-integration', corsOrigin: 'http://front.example.invalid, http://localhost:5173',
    database: { host: '127.0.0.1', port: 5432, username: 'test', password: '', name: 'test' },
    storage: { region: 'us-east-1', bucket: 'aguafix-test' },
    mail: { maintenanceEmail: 'crew@example.invalid' },
  } },
};
require.cache[require.resolve('../dist/auth/auth.config')] = {
  exports: { authConfig: {
    secret: randomBytes(48).toString('base64url'), expiresIn: 900,
    issuer: 'aguafix-api', audience: 'aguafix-front',
  } },
};
require.cache[require.resolve('../dist/users/admin.config')] = {
  exports: { adminConfig: { userIds: [] } },
};

const { Test } = require('@nestjs/testing');
const { getDataSourceToken } = require('@nestjs/typeorm');
const { AppModule } = require('../dist/app.module');
const { configureApp, parseCorsOrigins } = require('../dist/configure-app');
const { EmailService } = require('../dist/common/email/email.service');
const { StorageService } = require('../dist/storage/storage.service');
const users = [], reports = [], emails = [];
let app, baseUrl;

const userRepository = {
  create(data) { return { ...data }; },
  async save(data) { const user = { ...data, id: users.length + 1 }; users.push(user); return user; },
  async findOne({ where }) {
    return users.find((user) => Object.entries(where).every(([key, value]) => user[key] === value)) || null;
  },
  async find() { return users; },
};
const reportRepository = {
  create(data) { return { ...data }; },
  async save(data) { const report = { ...data, id: reports.length + 1 }; reports.push(report); return report; },
  async find() { return reports; },
};

before(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getDataSourceToken()).useValue({
      entityMetadatas: [], options: { type: 'postgres' },
      getRepository(entity) { return entity.name === 'User' ? userRepository : reportRepository; },
    })
    .overrideProvider(StorageService).useValue({ async uploadFile() { return 'https://images.example.invalid/reports/test.png'; } })
    .overrideProvider(EmailService).useValue({ async sendEmail(...data) { emails.push(data); } })
    .compile();
  app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  baseUrl = await app.getUrl();
});

after(async () => { await app?.close(); });

test('la aplicacion completa permite registro, JWT, perfil, reporte y listado', async () => {
  const password = randomBytes(24).toString('hex');
  let response = await fetch(`${baseUrl}/users`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Integracion', email: 'INTEGRATION@example.invalid', password }),
  });
  assert.equal(response.status, 201);
  const registered = await response.json();
  assert.equal(registered.password, undefined);
  assert.notEqual(users[0].password, password);
  response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: registered.email, password }),
  });
  assert.equal(response.status, 201);
  const session = await response.json();
  const headers = { Authorization: `Bearer ${session.accessToken}` };
  response = await fetch(`${baseUrl}/auth/me`, { headers });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), registered);
  const body = new FormData();
  for (const [key, value] of Object.entries({ address: 'Prueba', description: 'Fuga', severity: 'low', reporterPhone: '4771234567' })) {
    body.set(key, value);
  }
  body.set('photo', new Blob([Buffer.from('foto simulada')], { type: 'image/png' }), 'test.png');
  response = await fetch(`${baseUrl}/reports`, { method: 'POST', headers, body });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).photoUrl, 'https://images.example.invalid/reports/test.png');
  assert.equal(emails.length, 1);
  response = await fetch(`${baseUrl}/reports`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).length, 1);
  response = await fetch(`${baseUrl}/users`, { headers });
  assert.equal(response.status, 403, 'por defecto no se concede administracion a ningun usuario');
});

test('el preflight del front permite Authorization y JSON sin requerir login', async () => {
  const response = await fetch(`${baseUrl}/reports`, {
    method: 'OPTIONS', headers: {
      Origin: 'http://front.example.invalid', 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://front.example.invalid');
  assert.match(response.headers.get('access-control-allow-headers'), /Authorization/i);
  assert.match(response.headers.get('access-control-allow-headers'), /Content-Type/i);
  assert.equal(response.headers.get('access-control-allow-credentials'), null);
});

test('un origen ajeno no recibe permiso CORS y los errores conservan CORS para el front', async () => {
  let response = await fetch(`${baseUrl}/reports`, {
    method: 'OPTIONS', headers: { Origin: 'http://ajeno.example.invalid', 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  response = await fetch(`${baseUrl}/reports`, {
    method: 'POST', headers: { Origin: 'http://front.example.invalid' },
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://front.example.invalid');
});

test('CORS valida origen exacto y no permite comodines, credenciales ni rutas', () => {
  assert.deepEqual(parseCorsOrigins(''), []);
  assert.deepEqual(parseCorsOrigins('http://localhost:5173, http://localhost:5173'), ['http://localhost:5173']);
  for (const origin of ['*', 'file:///tmp/front', 'https://front.example.invalid/app',
    'https://front.example.invalid/', 'https://user:pass@front.example.invalid', 'invalido']) {
    assert.throws(() => parseCorsOrigins(origin), /CORS_ORIGIN/);
  }
});

test('Helmet protege respuestas y el endpoint raiz funciona con los modulos reales', async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.deepEqual(await response.json(), { service: 'AguaFix API', status: 'ok', version: '3.0.0-integration', message: 'AguaFix III en produccion' });
});

test('el limite de intentos de login se aplica en la aplicacion real', async () => {
  // El primer test ya hizo un login en esta IP: quedan cuatro intentos de los cinco.
  const options = { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'missing@example.invalid', password: randomBytes(24).toString('hex') }) };
  for (let attempt = 0; attempt < 4; attempt++) {
    assert.equal((await fetch(`${baseUrl}/auth/login`, options)).status, 401);
  }
  const blocked = await fetch(`${baseUrl}/auth/login`, options);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});
