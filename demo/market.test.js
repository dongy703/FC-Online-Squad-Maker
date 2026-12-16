const {test}=require('node:test');
const assert=require('node:assert/strict');
const Market=require('./market');
const now=Date.parse('2026-01-02T00:01:00+09:00');

test('BP 예산은 빈칸만 제한 없음, 정수와 조·억·만 단위를 정확히 읽는다',()=>{
  for (const [input,expected] of [[' ',null],['0',0n],['1,000 BP',1000n],['9007199254740993',9007199254740993n],
    ['1조 2,500억',1250000000000n],['2.5억',250000000n],['1경 300만 1',10000000003000001n]]) {
    assert.equal(Market.parseBudget(input),expected,input);
  }
  for (const bad of ['-1','1원','1e5','3억5억','1만1억','12,34','천','2.5','1.00001만','BP','100 200']) {
    assert.throws(()=>Market.parseBudget(bad),RangeError,bad);
  }
});

test('0강은 제외하고, 1강 이상 미등록 시세는 합계와 차액을 확정하지 않는다',()=>{
  const byId=new Map([[1,{prices:{1:'9007199254740993',2:'0'}}],[2,{prices:{1:25,2:0}}]]);
  assert.equal(Market.price(byId.get(1),0),0n);
  assert.equal(Market.price(byId.get(1),2),null);
  assert.equal(Market.price(byId.get(2),2),null);
  assert.equal(Market.price(byId.get(2),3),null);
  assert.deepEqual(Market.summarize([[1,1],[2,1]],byId),{known:9007199254741018n,missing:0,total:9007199254741018n});
  assert.equal(Market.summarize([[1,0],[2,1]],byId).total,25n);
  const cost=Market.summarize([[1,1],[2,2]],byId);
  assert.deepEqual(cost,{known:9007199254740993n,missing:1,total:null});
  const compare=Market.compare(cost.total,{'2026-01-01':['25','squad']},now);
  assert.equal(compare.yesterday,null);
  assert.equal(compare.points.at(-1).price,25n);
  assert.deepEqual(Market.example([[2,2]],byId,now).days,{});
});

test('0으로 기록된 일별 값은 거래 금액이나 최저가로 표시하지 않는다',()=>{
  const result=Market.compare(90n,{'2025-12-26':['0','center'],'2026-01-01':['80','squad']},now);
  assert.equal(result.lastWeek,null);
  assert.equal(result.low,80n);
});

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

test('요청 제한 대기 중에는 수동 조회도 합치고 실패 후 다음 자동 조회에서 복구한다',async t=>{
  let time=now,calls=0;
  t.mock.method(Date,'now',()=>time);
  const rows=[[1,1]];
  const client=Market.client(async()=>{
    if (++calls===1) throw Object.assign(new Error('busy'),{retryAfter:20});
    return {stamp:Math.floor(time/1000),days:{}};
  },()=>{});
  await client.load(rows);
  assert.equal(client.read(rows).retryAt,now+20000);
  time+=19000;
  await client.load(rows,true);
  assert.equal(calls,1);
  time+=42000;
  await client.load(rows);
  assert.equal(calls,2);
  assert.equal(client.read(rows).error,false);
  time+=61000;
  await client.load(rows);
  assert.equal(calls,2);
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
