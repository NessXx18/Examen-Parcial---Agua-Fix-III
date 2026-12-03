const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');

require.cache[require.resolve('../dist/config/envs')] = {
  exports: { envs: { appVersion: '3.0.0-test' } },
};
const { Test } = require('@nestjs/testing');
const { AppController } = require('../dist/app.controller');

test('GET / publica estado y version sin mostrar configuracion privada', async () => {
  const module = await Test.createTestingModule({ controllers: [AppController] }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const response = await fetch(await app.getUrl());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      service: 'AguaFix API', status: 'ok', version: '3.0.0-test', message: 'AguaFix III en produccion',
    });
  } finally {
    await app.close();
  }
});
