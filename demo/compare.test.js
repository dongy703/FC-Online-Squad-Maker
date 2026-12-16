const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compare}=require('./compare');
const {labels,overall}=require('./team-colors');

function entry(grade,gold,traits) {
  const stats=Object.fromEntries(Object.values(labels).map(name=>[name,100]));
  return {grade,card:{stats,gold,traits,prices:{1:'9007199254740993',8:'9007199254740994',9:'0'}}};
}
test('비교는 같은 자리와 적응도에서 강화만 적용하고 능력치·시세·특성을 비교한다',()=>{
  const a=entry(1,['트릭스터'],['트릭스터','공통']);
  const b=entry(8,['블로커'],['블로커','공통']);
  b.card.stats['골 결정력']=142;
  const original=structuredClone([a,b]);
  const result=compare([a,b],'ST',5);
  assert.deepEqual(result.ratings,[104,overall(b.card.stats,'ST')+19]);
  assert.equal(result.difference,1n);
  assert.equal(result.stats.length,34);
  assert.deepEqual(result.stats.find(([label])=>label==='골 결정력'),['골 결정력',104,161]);
  assert.deepEqual(result.traits[0],[{name:'트릭스터',gold:true,unique:true},{name:'공통',gold:false,unique:false}]);
  assert.deepEqual([a,b],original);
  assert.deepEqual(compare([b,a],'GK',5).ratings,[119,104]);
  assert.equal(compare([b,a],'GK',5).difference,-1n);
});
test('가격을 모르면 시세 차이를 표시하지 않는다',()=>{
  const a=entry(1,[]),b=entry(9,[]);
  assert.equal(compare([a,b],'CF',5).difference,null);
});
