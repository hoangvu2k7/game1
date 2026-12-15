const fs = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const sourceFiles = ['index.html', 'styles.css', 'shop.css', 'lobby.css', 'customize.js', 'scenes.js', 'events.js', 'event-ui.js', 'arena.css', 'main.js', 'gameplay.js', 'arena-client.js', 'arena-ui.js', 'lobby-art.js', 'driver-art.js', 'jeep-art.js', 'wheel-art.js', 'physics.js', 'track-cars.js', 'renderer.js', 'vehicle-art.js', 'audio.js', 'catalog.js', 'shop.js', 'app-platform.js', 'manifest.webmanifest', 'sw.js'];

sourceFiles.push('gifts.js', 'gift-ui.js', 'gifts.css');

const giftServer = process.env.GIFT_SERVER_URL ? new URL(process.env.GIFT_SERVER_URL) : null;
if (giftServer && (giftServer.protocol !== 'https:' || giftServer.username || giftServer.password ||
    giftServer.pathname !== '/' || giftServer.search || giftServer.hash)) {
  throw new Error('GIFT_SERVER_URL must be an HTTPS origin without credentials, path or query.');
}

function copyBundle(destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const name of sourceFiles) {
    const source = path.join(root, name);
    if (!fs.existsSync(source)) throw new Error(`Missing required game asset: ${name}`);
    if (giftServer && name === 'index.html') {
      const html = fs.readFileSync(source, 'utf8').replace('name="gift-server" content=""', `name="gift-server" content="${giftServer.origin}"`);
      fs.writeFileSync(path.join(destination, name), html);
    } else if (giftServer && name === 'sw.js') {
      // A Pages variable can change without a code commit. A new cache name
      // makes existing installations pick up the corresponding index.html.
      const tag = createHash('sha256').update(giftServer.origin).digest('hex').slice(0, 12);
      const worker = fs.readFileSync(source, 'utf8').replace("const CACHE = 'hill-rush-", `const CACHE = 'hill-rush-${tag}-`);
      fs.writeFileSync(path.join(destination, name), worker);
    } else fs.copyFileSync(source, path.join(destination, name));
  }
  fs.cpSync(path.join(root, 'icons'), path.join(destination, 'icons'), { recursive: true });
  const packageInfo = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  fs.writeFileSync(path.join(destination, 'build-info.json'), JSON.stringify({ name: 'Hill Rush', version: packageInfo.version, builtAt: new Date().toISOString() }, null, 2));
  console.log(`Packaged game assets: ${path.relative(root, destination)}`);
}

copyBundle(output);
if (process.argv.includes('--android')) copyBundle(path.join(root, 'android', 'app', 'src', 'main', 'assets', 'public'));
