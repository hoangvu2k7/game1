// Local-only browser benchmark. Usage: node scripts/benchmark-render.cjs <baseline-folder>
// A baseline folder can contain just changed JS files; other modules use this checkout.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const baseline = process.argv[2] ? path.resolve(process.argv[2]) : null;
if (!baseline || !fs.existsSync(path.join(baseline, 'renderer.js'))) {
  console.error('Pass a baseline folder containing renderer.js.');
  process.exit(1);
}
http.createServer((request, response) => {
  const route = new URL(request.url, 'http://127.0.0.1').pathname;
  let file;
  if (route === '/') file = path.join(root, 'tests', 'fixtures', 'render-benchmark.html');
  else {
    const match = /^\/(baseline|current)\/([a-z-]+\.js)$/.exec(route);
    if (!match) { response.writeHead(404).end(); return; }
    const snapshot = path.join(baseline, match[2]);
    file = match[1] === 'baseline' && fs.existsSync(snapshot) ? snapshot : path.join(root, match[2]);
  }
  fs.readFile(file, (error, content) => {
    if (error) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(content);
  });
}).listen(0, '127.0.0.1', function () {
  console.log(`Renderer benchmark: http://127.0.0.1:${this.address().port}`);
});
