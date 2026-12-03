const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { verify } = require('../scripts/verify-availability.cjs');
test('verificación de despliegue acepta versión correcta y rechaza la errónea', async () => {
  const server = http.createServer((req, res) => { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({ service:'AguaFix API',status:'ok',version:'test-sha' })); });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/`;
    await verify(url,'test-sha',{attempts:1});
    await assert.rejects(verify(url,'wrong-version',{attempts:2,interval:1}), /no publicó/);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
