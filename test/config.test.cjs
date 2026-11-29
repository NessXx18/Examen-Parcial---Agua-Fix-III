const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { resolve } = require('node:path');

function load(module, variables) {
  return spawnSync(process.execPath, ['-e', `require(${JSON.stringify(module)})`], {
    cwd: resolve(__dirname, '..'), encoding: 'utf8',
    env: { ...process.env, DOTENV_CONFIG_PATH: resolve(__dirname, 'no-local-env'), ...variables },
  });
}

test('la configuracion JWT exige una clave privada y una vigencia positiva', () => {
  const module = './dist/auth/auth.config';
  const secret = randomBytes(48).toString('base64url');
  for (const JWT_SECRET of ['', 'corta']) {
    const result = load(module, { JWT_SECRET, JWT_EXPIRES_IN_SECONDS: '900' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /JWT_SECRET/);
  }
  assert.equal(load(module, { JWT_SECRET: secret, JWT_EXPIRES_IN_SECONDS: '900' }).status, 0);
  for (const JWT_EXPIRES_IN_SECONDS of ['0', '-1', 'invalido']) {
    assert.notEqual(load(module, { JWT_SECRET: secret, JWT_EXPIRES_IN_SECONDS }).status, 0);
  }
});

test('la configuracion administrativa solo admite IDs positivos y puede quedar vacia', () => {
  const module = './dist/users/admin.config';
  for (const ADMIN_USER_IDS of ['', '1, 2, 2']) {
    assert.equal(load(module, { ADMIN_USER_IDS }).status, 0);
  }
  for (const ADMIN_USER_IDS of ['0', '-1', 'admin', '1.5', '9007199254740992']) {
    const result = load(module, { ADMIN_USER_IDS });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /ADMIN_USER_IDS/);
  }
});
