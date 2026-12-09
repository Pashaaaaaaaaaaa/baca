const { spawn } = require('node:child_process');

const baseUrl = (process.env.BACA_API_BASE_URL || 'http://localhost:8080/api').replace(/\/$/, '');
const requestCount = Number(process.env.BACA_EDGE_BURST_REQUESTS || 60);

function curlStatus() {
  return new Promise((resolve, reject) => {
    const child = spawn('curl.exe', [
      '--silent', '--show-error', '--output', 'NUL', '--write-out', '%{http_code}',
      `${baseUrl}/health`,
    ], { windowsHide: true });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error('curl.exe could not reach the gateway'));
      resolve(Number(output));
    });
  });
}

Promise.all(Array.from({ length: requestCount }, () => curlStatus()))
  .then((statuses) => {
    const limited = statuses.filter((status) => status === 429).length;
    const successful = statuses.filter((status) => status === 200).length;
    if (limited < 1 || successful < 1) throw new Error('Burst did not demonstrate both accepted and rate-limited requests');
    console.log(`PASS gateway edge burst: ${successful} accepted, ${limited} rate-limited (429), ${statuses.length} total`);
  })
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
