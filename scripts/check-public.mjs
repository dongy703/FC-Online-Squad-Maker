// Verify the sample-only build without reading any data from the checkout.
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {runInNewContext,Script} from 'node:vm';

const out=new URL('../dist/',import.meta.url);
const files=await readdir(out);
const html=await readFile(new URL('index.html',out),'utf8');
const links=Array.from(html.matchAll(/<(?:link|script) [^>]*?(?:href|src)="([^"]+)"/g),m=>m[1]);
assert.deepEqual([...files].sort(),['index.html',...links].sort());
assert.ok(links.includes('sample.js'));
const sources=new Map();
for (const name of files) {
  assert.match(name,/^[a-z-]+\.(?:js|css|html)$/);
  const source=await readFile(new URL(name,out),'utf8');
  const clean=source.replaceAll('http://www.w3.org/2000/svg','');
  const blocked=/https?:\/\/|\.local\.|squadBridge|X-Squad-Key|sb_secret_|SUPABASE_SECRET|\b(?:fetch|importScripts)\s*\(|XMLHttpRequest|WebSocket|sendBeacon|@import/i;
  assert.ok(!blocked.test(clean),'Review public file '+name);
  if (name.endsWith('.js')) {
    new Script(source,{filename:name});
    sources.set(name,source);
  }
}
const scriptNames=links.filter(n=>n.endsWith('.js'));
assert.deepEqual(scriptNames.slice(-3),['sample.js','app.js','search.js']);
const context={window:{}};
runInNewContext(scriptNames.slice(0,-2).map(n=>sources.get(n)).join('\n'),context,{timeout:5000});
const {squadData:data,squadMedia:media}=context.window;
assert.equal(data.sample,true);
assert.equal(data.cards.length,96);
assert.equal(new Set(data.cards.map(c=>c.pid)).size,48);
assert.equal(new Set(data.cards.map(c=>c.club)).size,3);
assert.equal(media.market,undefined);
for (const c of data.cards) {
  for (const image of [...media.face(c),media.frame(c),media.club(c),media.nation(c),media.league(c),media.season(c.season),media.trait(c.gold[0])])
    assert.ok(image.startsWith('data:image/svg+xml,') || image.startsWith('data:image/svg+xml;charset=utf-8,'));
}
console.log('Public build OK · '+files.length+' local files · 3 fictional clubs · 48 players · 96 cards');
