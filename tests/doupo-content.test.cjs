const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const content=require('../assets/js/doupo-content.js');
const userFlames=require('../assets/js/user-flames.js');

// SHA-256 of JSON.stringify for each catalogue evaluated from its original index.html declaration.
const originalHashes={
  "DIFFICULTY": "c5b5abed56ac2c6795ee5022cedfb06c0ee6f4613f44539be491e57b7e3a6282",
  "RACES": "b528dde6be0257fdb4b2a1ca84f2ee47c354b3ca0ed418b14a56882d482556a8",
  "IDENTITIES": "704a3e22c54fd117337e1c14c73032c97e6795b8736f47a8759a5624b75f388d",
  "STAT_CONFIG": "ed53099779c04669850a56c83e9823dae0a6d1e62ff698cd87a153902e885874",
  "PERF_STAT_LABELS": "c5b68a8a0d82e5a30c937e68e34ed07fd7b52bef32beb8f1afff203c20540766",
  "TALENTS": "7044d99961e0be2195c23f4fad11200f3c95c59e5d6f8990bc5490aedd0c7363",
  "TALENT_TIERS": "4e40ef8e23d46c03e56a9d8c5d8c4c66e7248012f0e5b2a992c708769e0e84cb",
  "DOUQI_ATTRS": "8bee896749a8d2fd2e8ded40d4cb3f88497ad698470b28ffe0b654410ea0e31a",
  "REGION_DATA": "3de3bdd84cb79293b65bbbd8f76a6bce24d47fee9b6840a3644a288e1ccf3072",
  "ROOM_DATA": "e6b256a3a4965f10d17fef1e2632493f09f033eef3e37cfbe746026d821d1386",
  "HEAVENLY_FLAMES": "bc415965f65c37a2b4f39faad11da274c34da69957e87f893bb9c13e33206822",
  "MARKET_ITEMS": "4ddcbd1e9fe913f41897e925e411167625b8fd79a6615000491b77c5c50b5a1d",
  "MARKET_LOCATIONS": "3a027daed41d0f5aa46a360a8d3105143834357c8717a3953217fe51263ecdfa",
  "DOUQI_REALMS": "1f111ae3a38f36caf9f49945583759dbcff796c3f7eb04f19fdae0ed44316695",
  "NPC_DYNAMIC_RULES": "3ca4ebee3cf5722896880d14d129132c505471e0fa0606352e36e3b0e8ed2f22",
  "DEFAULT_STYLE_GUIDE": "8a6f08c8497c19a8405129f7e73f7e36969e6c2c932bfba581eb0b8bad27191b"
};
const originalMedia=[];

test('every extracted catalogue preserves the original values, ordering, numbers and text',()=>{
  assert.deepEqual(Object.keys(content),Object.keys(originalHashes));
  for(const [name,digest]of Object.entries(originalHashes))assert.equal(crypto.createHash('sha256').update(JSON.stringify(content[name])).digest('hex'),digest,name);
});

test('browser and CommonJS content use the same supplied flame data without any live game or media runtime',()=>{
  const context={DoupoUserFlames:userFlames};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/doupo-content.js'),'utf8'),context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.DoupoContent)),content);
  for(const rank of [18,20,21]){const actual=content.HEAVENLY_FLAMES.find(row=>row.rank===rank),supplied=userFlames.flames.find(row=>row.rank===rank);for(const key of Object.keys(supplied))assert.deepEqual(actual[key],supplied[key],rank+':'+key);}
  assert.deepEqual(Object.keys(context).sort(),['DoupoContent','DoupoUserFlames']);
});

test('content-owned media paths are unchanged and the content module performs no media work',()=>{
  const paths=[];
  function visit(value){if(typeof value==='string')for(const match of value.matchAll(/assets\/(?:images|audio|video)\/[^\s\"'<>)]*/g))paths.push(match[0]);else if(value&&typeof value==='object')for(const item of Object.values(value))visit(item);}
  for(const value of Object.values(content))visit(value);
  assert.deepEqual(paths,originalMedia);
  const context={DoupoUserFlames:userFlames};
  for(const key of ['document','Image','fetch','createImageBitmap','OffscreenCanvas'])Object.defineProperty(context,key,{get(){throw Error('content must not access '+key);}});
  assert.doesNotThrow(()=>vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/doupo-content.js'),'utf8'),context));
});
