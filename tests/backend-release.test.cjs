'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {audit,plan}=require('../tools/release.cjs');
test('release includes all backend runtime dependencies in its audit and excludes private source from static output',()=>{
 const report=audit(),selected=plan();
 assert.deepEqual(report.missing,[]);assert.deepEqual(report.backendMissing,[]);
 assert.ok(selected.includes('index.html'));assert.ok(selected.includes('map.html'));
 assert.ok(!selected.some(x=>x.startsWith('tools/')||x.startsWith('hosting/')||x.startsWith('tests/')||x.startsWith('.env')||x.endsWith('.bak')));
 for(const file of ['hosting/vercel-gate.cjs','tools/discord-gate.cjs','tools/discord-redis-store.cjs','tools/serve.cjs']){
  const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  for(const match of source.matchAll(/require\(['"](\.[^'"]+)['"]\)/g))assert.ok(fs.existsSync(path.resolve(__dirname,'..',path.dirname(file),match[1])),'Missing runtime module');
 }
});
