const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
require('reflect-metadata');

// Configuración aislada: no lee .env ni utiliza credenciales reales.
require.cache[require.resolve('../dist/config/envs')] = {
  exports: { envs: {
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
  exports: { adminConfig: { userIds: [1] } },
};

const { Test } = require('@nestjs/testing');
const { ValidationPipe } = require('@nestjs/common');
const { ReportsController } = require('../dist/reports/reports.controller');
const { ReportsService } = require('../dist/reports/reports.service');
const { ReportsRepository } = require('../dist/reports/repositories/reports.repository');
const { EmailService } = require('../dist/common/email/email.service');
const { StorageService } = require('../dist/storage/storage.service');
const { AuthController } = require('../dist/auth/auth.controller');
const { AuthService } = require('../dist/auth/auth.service');
const { UsersService } = require('../dist/users/users.service');
const { UsersRepository } = require('../dist/users/repositories/users.repository');
const { generateReportTemplate } = require('../dist/reports/templates/report.template');
const { TokensModule } = require('../dist/auth/tokens.module');
const { JwtService } = require('@nestjs/jwt');
const { UsersController } = require('../dist/users/users.controller');
const { AdminGuard } = require('../dist/users/admin.guard');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1kAAAAASUVORK5CYII=', 'base64');
const dto = { address: 'Hidalgo 123', description: 'Fuga en banqueta', severity: 'high', reporterPhone: '4771234567' };
let app, baseUrl, storage, jwt, accessToken;
let reports = [], users = [], uploads = [], emails = [], events = [];
let s3Failure = false;

before(async () => {
  const module = await Test.createTestingModule({
    imports: [TokensModule],
    controllers: [ReportsController, AuthController, UsersController],
    providers: [ReportsService, StorageService, AuthService, UsersService, AdminGuard,
      { provide: ReportsRepository, useValue: {
        async create(data, photoUrl) {
          events.push('database');
          const report = { ...data, id: reports.length + 1, photoUrl, repairPhotoUrl: null, isResolved: false };
          reports.push(report);
          return report;
        },
        async findAll() { return reports; },
      } },
      { provide: EmailService, useValue: {
        async sendEmail(to, subject, html) { events.push('email'); emails.push({ to, subject, html }); },
      } },
      { provide: UsersRepository, useValue: {
        async findByEmail(email) { return users.find(user => user.email === email) || null; },
        async findById(id) { return users.find(user => user.id === id) || null; },
        async findAll() { return users; },
        async create(data, password) {
          const user = { ...data, isNotificationEnabled: data.isNotificationEnabled ?? true,
            email: data.email.toLowerCase(), password, id: users.length + 1 };
          users.push(user);
          return user;
        },
      } },
    ],
  }).compile();
  jwt = module.get(JwtService);
  storage = module.get(StorageService);
  storage.client.send = async command => {
    if (s3Failure) throw new Error('S3 unavailable');
    events.push('s3');
    uploads.push(command.input);
    return {};
  };
  app = module.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  baseUrl = await app.getUrl();
});

after(async () => { await app?.close(); });
beforeEach(() => {
  reports = []; users = []; uploads = []; emails = []; events = []; s3Failure = false;
  accessToken = jwt.sign({ sub: '42' });
});

function fetchWithSession(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${accessToken}` },
  });
}

function form({ photo = png, type = 'image/png', field = 'photo', data = dto } = {}) {
  const body = new FormData();
  for (const [key, value] of Object.entries(data)) body.set(key, value);
  if (photo !== null) body.set(field, new Blob([photo], { type }), 'fuga.png');
  return body;
}

test('POST multipart sube a reports/, guarda URL y envía correo con imagen, en ese orden', async () => {
  const response = await fetchWithSession(`${baseUrl}/reports`, { method: 'POST', body: form() });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.match(result.photoUrl, /^https:\/\/aguafix-test\.s3\.us-east-1\.amazonaws\.com\/reports\/[\da-f-]+\.png$/);
  assert.equal(result.repairPhotoUrl, null);
  assert.equal(uploads[0].Bucket, 'aguafix-test');
  assert.match(uploads[0].Key, /^reports\//);
  assert.equal(uploads[0].ContentType, 'image/png');
  assert.deepEqual(uploads[0].Body, png);
  assert.deepEqual(events, ['s3', 'database', 'email']);
  assert.equal(emails[0].to, 'crew@example.invalid');
  assert.ok(emails[0].html.includes(`<img src="${result.photoUrl}"`));
  for (const value of Object.values(dto)) assert.ok(emails[0].html.includes(value));
});

test('GET incluye photoUrl y repairPhotoUrl, también en los reportes anteriores', async () => {
  reports.push({ ...dto, id: 1, photoUrl: null, repairPhotoUrl: null });
  await fetchWithSession(`${baseUrl}/reports`, { method: 'POST', body: form() });
  const response = await fetch(`${baseUrl}/reports`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.length, 2);
  assert.equal(body[0].photoUrl, null);
  assert.ok(body[1].photoUrl);
  assert.equal(body[1].repairPhotoUrl, null);
});

test('POST sin photo responde 400 y no genera efectos externos', async () => {
  const response = await fetchWithSession(`${baseUrl}/reports`, { method: 'POST', body: form({ photo: null }) });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /photo/);
  assert.deepEqual(events, []);
});

test('POST JSON sin archivo sigue rechazando la foto faltante', async () => {
  const response = await fetchWithSession(`${baseUrl}/reports`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dto),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(events, []);
});

test('rechaza foto vacía, contenido falso, MIME incorrecto y nombre de campo incorrecto', async () => {
  for (const options of [
    { photo: Buffer.alloc(0) },
    { photo: Buffer.from('<script>fake</script>') },
    { type: 'application/pdf' },
    { field: 'file' },
  ]) {
    const response = await fetchWithSession(`${baseUrl}/reports`, { method: 'POST', body: form(options) });
    assert.equal(response.status, 400);
  }
  assert.deepEqual(events, []);
});

test('rechaza fotos mayores a 5 MB antes de subirlas', async () => {
  const response = await fetchWithSession(`${baseUrl}/reports`, {
    method: 'POST', body: form({ photo: Buffer.alloc(5 * 1024 * 1024 + 1) }),
  });
  assert.equal(response.status, 413);
  assert.deepEqual(events, []);
});

test('campos inválidos no suben archivo ni crean reporte', async () => {
  const response = await fetchWithSession(`${baseUrl}/reports`, {
    method: 'POST', body: form({ data: { ...dto, severity: 'urgent' } }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(events, []);
});

test('un fallo de S3 devuelve 502 sin guardar ni enviar correo', async () => {
  s3Failure = true;
  const response = await fetchWithSession(`${baseUrl}/reports`, { method: 'POST', body: form() });
  assert.equal(response.status, 502);
  assert.deepEqual(events, []);
  assert.equal(reports.length, 0);
  assert.equal(emails.length, 0);
});

test('la plantilla escapa los campos de texto y el atributo src', () => {
  const html = generateReportTemplate({ ...dto, address: '<script>x</script>', description: '" & < >' }, 'https://example.invalid/a?x="&y=1');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('src="https://example.invalid/a?x=&quot;&amp;y=1"'));
});

test('registro y login del primer parcial conservan hash y no exponen contraseña', async () => {
  const password = require('node:crypto').randomUUID();
  const account = { name: 'Ciudadano de prueba', email: 'citizen@example.invalid', password };
  let response = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(account),
  });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).password, undefined);
  assert.notEqual(users[0].password, password);
  response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: account.email, password }),
  });
  assert.equal(response.status, 201);
  const session = await response.json();
  assert.equal(session.password, undefined);
  assert.equal(session.id, users[0].id);
  assert.equal(session.tokenType, 'Bearer');
  assert.equal(session.expiresIn, 900);
  const claims = jwt.verify(session.accessToken);
  assert.equal(claims.sub, String(users[0].id));
  assert.equal(claims.exp - claims.iat, 900);
  assert.equal(claims.password, undefined);
  const me = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).email, account.email);
  response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: account.email, password: require('node:crypto').randomUUID() }),
  });
  assert.equal(response.status, 401);
});

test('POST /reports sin sesion o con JWT invalido responde 401 antes de generar efectos', async () => {
  const altered = jwt.sign({ sub: '42' }, { secret: randomBytes(48).toString('base64url') });
  const expired = jwt.sign({ sub: '42' }, { expiresIn: -1 });
  const wrongAudience = jwt.sign({ sub: '42' }, { audience: 'otro-front' });
  const wrongIssuer = jwt.sign({ sub: '42' }, { issuer: 'otra-api' });
  const wrongAlgorithm = jwt.sign({ sub: '42' }, { algorithm: 'HS384' });
  const invalidSubject = jwt.sign({ sub: 'no-es-un-id' });
  for (const authorization of [undefined, 'Basic abc', 'Bearer invalid',
    `Bearer ${altered}`, `Bearer ${expired}`, `Bearer ${wrongAudience}`,
    `Bearer ${wrongIssuer}`, `Bearer ${wrongAlgorithm}`, `Bearer ${invalidSubject}`]) {
    const response = await fetch(`${baseUrl}/reports`, {
      method: 'POST', headers: authorization ? { Authorization: authorization } : {}, body: form(),
    });
    assert.equal(response.status, 401);
  }
  assert.deepEqual(events, []);
});

test('una cuenta inexistente no puede recuperar perfil con un token anterior', async () => {
  const response = await fetchWithSession(`${baseUrl}/auth/me`);
  assert.equal(response.status, 401);
});

test('POST /users conserva el registro, normaliza correo y responde 409 por duplicados', async () => {
  const account = { name: '  Ana  ', email: 'ANA@example.invalid', password: randomBytes(24).toString('hex') };
  let response = await fetch(`${baseUrl}/users`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(account),
  });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.deepEqual(Object.keys(result).sort(), ['email', 'id', 'isNotificationEnabled', 'name']);
  assert.equal(result.name, 'Ana');
  assert.equal(result.email, 'ana@example.invalid');
  assert.equal(result.isNotificationEnabled, true);
  response = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(account),
  });
  assert.equal(response.status, 409);
  assert.equal(users.length, 1);
});

test('GET /users requiere JWT y permiso de administrador y nunca devuelve hashes', async () => {
  users.push({ id: 1, name: 'Admin', email: 'admin@example.invalid',
    password: randomBytes(32).toString('hex'), isNotificationEnabled: true });
  let response = await fetch(`${baseUrl}/users`);
  assert.equal(response.status, 401);
  response = await fetchWithSession(`${baseUrl}/users`);
  assert.equal(response.status, 403);
  response = await fetch(`${baseUrl}/users`, {
    headers: { Authorization: `Bearer ${jwt.sign({ sub: '1' })}` },
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result, [{ id: 1, name: 'Admin', email: 'admin@example.invalid', isNotificationEnabled: true }]);
  assert.ok(!JSON.stringify(result).includes(users[0].password));
});

test('el registro no permite elegir ID ni asignarse privilegios administrativos', async () => {
  users.push({ id: 1, name: 'Admin existente', email: 'owner@example.invalid', isNotificationEnabled: true });
  const password = randomBytes(24).toString('hex');
  let response = await fetch(`${baseUrl}/users`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 1, role: 'admin', isAdmin: true, name: 'Ciudadano', email: 'new@example.invalid', password }),
  });
  assert.equal(response.status, 201);
  const citizen = await response.json();
  assert.equal(citizen.id, 2);
  assert.equal(citizen.role, undefined);
  assert.equal(citizen.isAdmin, undefined);
  response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: citizen.email, password }),
  });
  const session = await response.json();
  response = await fetch(`${baseUrl}/users`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
  assert.equal(response.status, 403);
});

test('usuarios invalidos y contraseñas mayores a 72 bytes se rechazan antes de persistir', async () => {
  const account = { name: 'Ciudadano', email: 'test@example.invalid', password: randomBytes(24).toString('hex') };
  for (const change of [{ name: ' ' }, { name: 'a'.repeat(101) }, { email: 'invalido' },
    { email: `${'a'.repeat(140)}@example.invalid` }, { password: 'abc' },
    { password: 'a'.repeat(73) }, { password: 'á'.repeat(37) }]) {
    const response = await fetch(`${baseUrl}/users`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...account, ...change }),
    });
    assert.equal(response.status, 400, JSON.stringify(change));
  }
  assert.equal(users.length, 0);
});
