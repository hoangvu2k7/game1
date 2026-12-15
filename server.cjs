const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { attachArena } = require('./arena-server.cjs');
const root = __dirname;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const publicFiles = new Set(['index.html','styles.css','shop.css','lobby.css','customize.js','scenes.js','events.js','event-ui.js','icons/menu.svg','icons/garage.svg','icons/winter.svg','main.js','gameplay.js','arena-client.js','arena-ui.js','arena.css','lobby-art.js','driver-art.js','jeep-art.js','wheel-art.js','physics.js','track-cars.js','renderer.js','vehicle-art.js','audio.js','catalog.js','shop.js','app-platform.js','manifest.webmanifest','sw.js','build-info.json','preview.png','icons/icon.svg','icons/icon-192.png','icons/icon-512.png']);
for (const asset of ['gifts.js', 'gift-ui.js', 'gifts.css']) publicFiles.add(asset);
const adminPage = 'https://hoangvu2k7.github.io/admingame1/';
async function createGameServer({ arena: arenaOptions, gifts: giftOptions, localAdminDir } = {}) {
  const { createGiftApi } = await import('./gift-server.mjs');
  const gifts = createGiftApi(giftOptions);
  const server = http.createServer((req, res) => {
    let pathname; try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400); res.end('Bad request'); return; }
    if (pathname.startsWith('/api/')) return gifts.handle(req, res, pathname);
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405, { Allow:'GET, HEAD' }); res.end(); return; }
    if (pathname === '/healthz') { res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-store' }); res.end(req.method === 'HEAD' ? '' : JSON.stringify({ status:'ok', arena:true })); return; }
    if (pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const adminEntry = ['/admin', '/admin/', '/admin.html'].includes(pathname);
    if (adminEntry && (!localAdminDir || pathname === '/admin/')) {
      res.writeHead(302, { Location: localAdminDir ? '/admin' : adminPage, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    // A sibling checkout can supply the three UI files for local development.
    const fromAdmin = localAdminDir && (adminEntry || pathname === '/admin.js' || pathname === '/admin.css');
    const asset = pathname === '/' || adminEntry ? 'index.html' : pathname.slice(1);
    if (!fromAdmin && !publicFiles.has(asset)) { res.writeHead(404); res.end('Not found'); return; }
    if (adminEntry) res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; connect-src 'self'");
    fs.readFile(path.join(fromAdmin ? localAdminDir : root, asset), (error, data) => {
      if (error) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': types[path.extname(asset)] || 'application/octet-stream', 'Cache-Control':'no-cache', 'X-Content-Type-Options':'nosniff' });
      res.end(req.method === 'HEAD' ? '' : data);
    });
  });
  const arena = await attachArena(server, arenaOptions);
  const close = async () => {
    await arena.close();
    if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    gifts.close();
  };
  return { server, arena, close };
}
async function start() {
  const { localAdminPassword } = await import('./gift-server.mjs');
  const password = localAdminPassword();
  const ui = path.resolve(root, '../admingame1/docs');
  const localAdminDir = !process.env.RENDER && process.env.NODE_ENV !== 'production' && fs.existsSync(path.join(ui, 'index.html')) ? ui : null;
  const { server, close } = await createGameServer({ gifts: { password }, localAdminDir });
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Hill Rush is running at http://localhost:${port}`);
    const address = localAdminDir ? `http://localhost:${port}/admin` : adminPage;
    console.log(password ? 'Quản trị mã quà tặng: ' + address : 'Đặt GIFT_ADMIN_PASSWORD để bật trang quản trị.');
  });
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const timer = setTimeout(() => process.exit(1), 8000);
    timer.unref();
    close().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
if (require.main === module) start().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { createGameServer };
