// Reproducible, offline calculation benchmark. No local catalog or browser I/O.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import Squad from '../demo/rules.js';
import TeamColors from '../demo/team-colors.js';
import Filter from '../demo/search-filter.js';
import Market from '../demo/market.js';

globalThis.TeamColors=TeamColors;
globalThis.window={};
await import('../demo/sample.js');
const {cards:sample,teams,colors}=window.squadData;
delete globalThis.TeamColors;
delete globalThis.window;

const size=94055,rounds=7;
function prepare() {
  return Array.from({length:size},(_,n)=>{
    const c=sample[n%sample.length];
    const pid=1+Math.floor(n/2),name=c.name+' '+pid;
    return {...c,pid,spid:(1+n%2)*1000000+pid,name,
      teams:c.teams.map(id=>teams[id]),colorIds:c.teams,
      searchName:Filter.normalize(name),searchSeason:Filter.normalize(c.season)};
  });
}

function time(fn) {
  const times=[];
  for (let i=0;i<=rounds;i++) {
    const start=performance.now();
    fn();
    if (i) times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);
  return times[Math.floor(times.length/2)].toFixed(1)+' ms';
}
const grade=()=>1;
const cards=prepare();
const slots=Squad.lineup('4-2-3-1');
const rules=Squad.defaultRules();
const price=c=>Market.price(c,1);
const state={cards,slots,picks:{},rules,price,...TeamColors.scoring(colors,slots,grade,5)};
const top=()=>Filter.sortCards(cards,grade,TeamColors.gradeBonus,'ovr',40);
const find=()=>cards.filter(c=>Filter.matchesName(c,'윤바다'));
const fold=()=>Filter.groupCards(Filter.sortCards(cards,grade,TeamColors.gradeBonus,'expensive'),true);
const finish=bpCap=>Squad.complete({...state,bpCap});
const limit=18_000_000n;

assert.equal(top().length,40);
assert.ok(find().length);
assert.equal(fold().length,Math.ceil(size/2));
for (const cap of [null,limit]) {
  const picks=finish(cap);
  assert.ok(picks);
  const xi=Object.values(picks);
  assert.equal(xi.length,11);
  assert.equal(new Set(xi.map(c=>c.pid)).size,11);
  assert.equal(picks.GK.pos,'GK');
  assert.ok(xi.reduce((n,c)=>n+c.salary,0)<=Squad.salaryCap);
  if (cap) assert.ok(xi.reduce((n,c)=>n+price(c),0n)<=cap);
}
console.log('Synthetic cards',size,'·',process.version,'·',process.platform,process.arch,'· median of',rounds);
console.table({
  '가상 카드 및 검색 키 준비':time(prepare),
  '이름 검색':time(find),
  'OVR 상위 40장':time(top),
  '가격순 정렬 및 동일 선수 접기':time(fold),
  '선발 11명 자동완성':time(()=>finish(null)),
  '1,800만 BP 예산 자동완성':time(()=>finish(limit))
});
