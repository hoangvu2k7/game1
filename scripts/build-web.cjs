const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const sourceFiles = ['index.html', 'styles.css', 'shop.css', 'lobby.css', 'customize.js', 'scenes.js', 'events.js', 'event-ui.js', 'arena.css', 'main.js', 'gameplay.js', 'arena-client.js', 'arena-ui.js', 'lobby-art.js', 'driver-art.js', 'jeep-art.js', 'wheel-art.js', 'physics.js', 'track-cars.js', 'renderer.js', 'vehicle-art.js', 'audio.js', 'catalog.js', 'shop.js', 'app-platform.js', 'manifest.webmanifest', 'sw.js'];

function copyBundle(destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const name of sourceFiles) {
    const source = path.join(root, name);
    if (!fs.existsSync(source)) throw new Error(`Missing required game asset: ${name}`);
    fs.copyFileSync(source, path.join(destination, name));
  }
  fs.cpSync(path.join(root, 'icons'), path.join(destination, 'icons'), { recursive: true });
  const packageInfo = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  fs.writeFileSync(path.join(destination, 'build-info.json'), JSON.stringify({ name: 'Hill Rush', version: packageInfo.version, builtAt: new Date().toISOString() }, null, 2));
  console.log(`Packaged game assets: ${path.relative(root, destination)}`);
}

copyBundle(output);
if (process.argv.includes('--android')) copyBundle(path.join(root, 'android', 'app', 'src', 'main', 'assets', 'public'));
