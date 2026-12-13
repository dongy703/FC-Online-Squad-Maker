const {test}=require('node:test');
const assert=require('node:assert/strict');
const Market=require('./market');
const now=Date.parse('2026-01-02T00:01:00+09:00');

test('한국 날짜 기준 오늘을 제외한 7일, 연도 변경과 전일·전주 차이',()=>{
  const days={'2025-12-26':['150','center'],'2026-01-01':['83','squad'],'2026-01-02':['999','squad']};
  const result=Market.compare(100n,days,now);
  assert.equal(result.points.length,7);
  assert.equal(result.yesterday,17n);
  assert.equal(result.lastWeek,-50n);
  assert.equal(result.low,83n);
  assert.equal(result.high,150n);
  assert.equal(result.points[0].source,'center');
  assert.equal(Market.day(now-120000),'2026-01-01');
});

test('6일치만 있으면 첫 가격을 7일 전으로 사용하지 않는다',()=>{
  const result=Market.compare(123n,{'2025-12-27':['100','squad'],'2026-01-01':['123','squad']},now);
  assert.equal(result.lastWeek,null);
  assert.equal(result.yesterday,0n);
  assert.equal(result.points[0].price,null);
  assert.equal(Market.compare(111n,{},now).high,null);
});

test('안전 정수보다 큰 BP도 차액을 보존한다',()=>{
  const bp=10000000000000003n;
  const result=Market.compare(bp,{'2026-01-01':[String(bp-1n),'squad']},now);
  assert.equal(result.yesterday,1n);
});

test('선수의 위치만 바뀌면 이력 재사용, 강화나 시즌이 바뀌면 분리',()=>{
  const rows=[[11,1],[22,2]];
  assert.equal(Market.key(rows),Market.key(rows.slice().reverse()));
  assert.notEqual(Market.key(rows),Market.key([[11,2],[22,2]]));
  assert.notEqual(Market.key(rows),Market.key([[12,1],[22,2]]));
});

test('갱신 중 요청 중복 방지, 누락 일자 보완, 통신 실패 시 기존 기록 보존',async()=>{
  const calls=[];
  const rows=[[1,2]];
  const client=Market.client(async (_,mode)=>{
    calls.push(mode);
    if (mode==='refresh') throw Error('offline');
    return {stamp:Math.floor(Date.now()/1000),supplement:mode==='quote',
      days:mode==='history'?{yesterday:['120','squad']}:{}};
  },()=>{});
  await Promise.all([client.load(rows),client.load(rows)]);
  await client.load(rows);
  assert.deepEqual(calls,['quote','history']);
  await client.load(rows,true);
  assert.equal(client.read(rows).error,true);
  assert.equal(client.read(rows).days.yesterday[0],'120');
  assert.equal(client.read([[1,1]]).days,undefined);
  await client.load([[1,0]]);
  assert.deepEqual(calls,['quote','history','refresh']);
});
