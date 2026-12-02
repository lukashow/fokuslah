import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

for (const target of ['chrome', 'firefox']) {
  const dir = resolve('.output', target + '-mv3');
  const read = (file) => JSON.parse(readFileSync(resolve(dir, file), 'utf8'));
  const m = read('manifest.json');
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.permissions.sort(), ['alarms', 'declarativeNetRequest', 'storage', 'tabs']);
  assert.deepEqual(m.optional_permissions.sort(), ['scripting', 'webNavigation']);
  assert.deepEqual(m.host_permissions, ['<all_urls>']);
  assert.deepEqual(m.web_accessible_resources, [
    { resources: ['blocked.html'], matches: ['<all_urls>'] },
  ]);
  assert.equal(m.content_scripts, undefined);
  assert.equal(m.externally_connectable, undefined);
  assert.equal(m.action.default_title, '__MSG_extensionName__');
  assert.equal(m.options_ui.open_in_tab, true);
  assert.deepEqual(
    m.background,
    target === 'chrome' ? { service_worker: 'background.js' } : { scripts: ['background.js'] },
  );
  if (target === 'firefox') assert.ok(m.browser_specific_settings.gecko.id);
  for (const file of [
    'background.js',
    'popup.html',
    'options.html',
    'blocked.html',
    ...Object.values(m.icons),
  ])
    assert.ok(existsSync(resolve(dir, file)), file);
  assert.ok(!existsSync(resolve(dir, 'driver.html')), 'QA driver must never ship');
  for (const locale of ['en', 'ms', 'zh_CN'])
    assert.ok(read('_locales/' + locale + '/messages.json').extensionName.message);
  process.stdout.write(
    target + ': packaged permissions, entrypoints, resources and locales verified\n',
  );
}
