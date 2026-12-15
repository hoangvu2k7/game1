import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const scope = 'https://example.test/game/';

// Record the URLs passed to Cache.addAll by the actual install handler.
async function precache(worker) {
  const handlers = {}, urls = new Set(), tasks = [];
  vm.runInNewContext(worker, {
    self: { addEventListener(name, fn) { handlers[name] = fn; } },
    caches: { open: async () => ({ addAll(files) {
      for (const file of files) urls.add(new URL(file, scope).href);
    } }) },
  });
  handlers.install({ waitUntil(task) { tasks.push(task); } });
  await Promise.all(tasks);
  return urls;
}

test('the offline cache and both packaged games include every local game dependency', async t => {
  // Run a clean copy of the build so stale files in dist and the Android
  // assets cannot mask a missing dependency or be overwritten by the test.
  const temp = mkdtempSync(join(root, 'tests', '.bundle-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const inputs = readdirSync(root).filter(name => /[.](js|css|html|webmanifest)$/.test(name));
  for (const name of [...inputs, 'icons', 'package.json', 'scripts/build-web.cjs']) {
    cpSync(join(root, name), join(temp, name), { recursive: true });
  }
  execFileSync(process.execPath, ['scripts/build-web.cjs', '--android'], { cwd: temp, env: { ...process.env, GIFT_SERVER_URL: '' } });

  const urls = await precache(readFileSync(join(temp, 'dist/sw.js'), 'utf8'));
  for (const name of ['admin.html', 'admin.css', 'admin.js', 'gift-server.mjs', 'gift-store.mjs', '.gift-data']) {
    assert.equal(urls.has(scope + name), false);
    for (const bundle of ['dist', 'android/app/src/main/assets/public']) assert.ok(!readdirSync(join(temp, bundle)).includes(name));
  }
  assert.ok(urls.has(scope) && urls.has(scope + 'index.html'));
  for (const url of [...urls, scope + 'sw.js']) {
    assert.ok(url.startsWith(scope), url + ' must work from a subdirectory');
    if (url === scope) continue;
    const name = url.slice(scope.length);
    const source = readFileSync(join(root, name));
    for (const bundle of ['dist', 'android/app/src/main/assets/public']) {
      assert.deepEqual(readFileSync(join(temp, bundle, name)), source, bundle + '/' + name);
    }

    // Check module imports, HTML and inline SVG references, CSS and app icons.
    if (!/[.](html|js|css|webmanifest)$/.test(name)) continue;
    const refs = /(?:\b(?:from|import)\b[\s(]*['"]|\b(?:src|href)=['"]|url\(\s*['"]?)([^'"\s)#]+)/g;
    const paths = Array.from(source.toString().matchAll(refs), match => match[1]);
    if (name.endsWith('.webmanifest')) paths.push(...JSON.parse(source).icons.map(icon => icon.src));
    for (const path of paths) {
      if (!path.startsWith('data:')) assert.ok(urls.has(new URL(path, url).href), name + ' needs ' + path + ' offline');
    }
  }

  const origin = 'https://gifts.example.test';
  const build = value => execFileSync(process.execPath, ['scripts/build-web.cjs', '--android'], {
    cwd: temp, env: { ...process.env, GIFT_SERVER_URL: value, GIFT_ADMIN_PASSWORD: 'private-test-value' }, stdio: 'pipe',
  });
  build(origin + '/');
  const worker = readFileSync(join(temp, 'dist/sw.js'), 'utf8');
  assert.notEqual(worker, readFileSync(join(root, 'sw.js'), 'utf8'));
  assert.deepEqual(await precache(worker), urls);
  for (const bundle of ['dist', 'android/app/src/main/assets/public']) {
    const html = readFileSync(join(temp, bundle, 'index.html'), 'utf8');
    assert.ok(html.includes(`name="gift-server" content="${origin}"`));
    assert.ok(!html.includes('private-test-value'));
  }
  build('https://new.example.test');
  assert.notEqual(readFileSync(join(temp, 'dist/sw.js'), 'utf8'), worker);
  assert.throws(() => build('http://example.test'), /GIFT_SERVER_URL/);
  assert.throws(() => build('https://example.test/?param=1'), /GIFT_SERVER_URL/);
});
