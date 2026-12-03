const { setTimeout: delay } = require('node:timers/promises');
async function verify(url, version, { attempts = 12, interval = 5000 } = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { 'Cache-Control': 'no-cache' } });
      const body = await response.json();
      if (response.status === 200 && body.service === 'AguaFix API' && body.status === 'ok' && body.version === version) {
        console.log(`OK: disponibilidad y versión ${version}`); return;
      }
    } catch { /* No mostrar cuerpos, configuración ni credenciales. */ }
    if (attempt < attempts) await delay(interval);
  }
  throw new Error('La API no publicó el estado y versión esperados dentro del plazo.');
}
module.exports = { verify };
if (require.main === module) {
  const hostname = process.env.NOIP_HOSTNAME || '';
  if (!/^(?=.{1,253}$)[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?$/i.test(hostname) || !process.env.EXPECTED_VERSION) {
    console.error('Configurar NOIP_HOSTNAME y EXPECTED_VERSION.'); process.exitCode = 1;
  } else verify(`http://${hostname}/?release=${encodeURIComponent(process.env.EXPECTED_VERSION)}`, process.env.EXPECTED_VERSION)
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
