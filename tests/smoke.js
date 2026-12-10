// FlyScout smoke test: opens the page in a real headless browser, clicks every
// tab and the main controls, and fails if the page throws any error.
// Run:  node tests/smoke.js        (from the repo root, after: npm i playwright)
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '.');
const srv = http.createServer((q, r) => {
  fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, d) => { if (e) { r.statusCode = 404; r.end(); } else r.end(d); });
}).listen(0);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGE ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.route(/cdn|fonts\./, r => r.request().url().includes('chart')
    ? r.fulfill({ contentType: 'application/javascript', body: 'window.Chart=function(){this.destroy=function(){}};Chart.defaults={font:{},plugins:{}};Chart.register=function(){};' })
    : r.fulfill({ body: '' }));
  await p.goto('http://localhost:' + srv.address().port + '/index.html'); await p.waitForTimeout(1500);
  const total = await p.textContent('#st-total');
  if (!/^\d+$/.test(total.trim())) errs.push('Dashboard total did not load: ' + total);
  for (const v of ['changelog', 'ratelines', 'trends', 'predictions', 'chat', 'glossary', 'settings', 'dashboard'])
    await p.evaluate(v => showView(v), v);
  await p.evaluate(() => go('processor'));
  await p.evaluate(() => go('market'));
  for (const v of ['High priority', 'Upcoming 90 days', 'New since last seen', 'All']) await p.click('.vchip:has-text("' + v + '")');
  const open = await p.$('#cl-list tbody tr'); if (open) { await open.click(); await p.keyboard.press('Escape'); }
  await b.close(); srv.close();
  const open2 = (fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<script/g) || []).length;
  const close2 = (fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<\/script>/g) || []).length;
  if (open2 !== close2) errs.push(`script tags mismatch: ${open2} open, ${close2} closed`);
  if (errs.length) { console.error('FAILED\n' + errs.join('\n')); process.exit(1); }
  console.log('OK - total entries:', total.trim(), '- no errors');
})();
