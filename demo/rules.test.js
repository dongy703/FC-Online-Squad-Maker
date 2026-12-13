const {test} = require('node:test');
const assert = require('node:assert/strict');
const {candidates,complete,forFormation} = require('./rules');

function card(pid,weak,trait,team='한강') {
  return {pid, weak, gold:[trait], teams:[team], pos:'LW', fit:{LM:90, RM:88, ST:85}};
}
const a = card(1,4,'트릭스터');
const b = card(2,5,'스피드스터');
const c = card(3,4,'스피드스터');
const d = card(4,5,'블로커');
const other = card(5,5,'트릭스터','해오름');
function make(min=1,picks={}) {
  return {slots:[{id:'LM',role:'윙'},{id:'RM',role:'윙'}], picks,
    cards:[a,b,c,d,other], team:'한강', rules:{윙:{min,traits:['트릭스터','스피드스터']}}};
}

test('팀컬러 AND (특성 OR 특성), 등록 포지션 무관',()=>{
  const state = make();
  assert.deepEqual(candidates(state,'LM'),[a,b,c]);
  state.rules.윙.traits = [];
  assert.deepEqual(candidates(state,'RM'),[a,b,c,d]);
});
test('일반 특성은 금특 검색에 포함하지 않는다',()=>{
  const state = make(0);
  state.cards = [{...a,traits:['트릭스터','플레이 메이커']}];
  state.rules.윙.traits = ['플레이 메이커'];
  assert.deepEqual(candidates(state,'LM'),[]);
  state.rules.윙.traits.push('트릭스터');
  assert.equal(candidates(state,'LM').length,1);
});
test('양발 최소 한 명은 다른 윙에 따라 달라지고 교체할 자리는 비워서 계산',()=>{
  assert.deepEqual(candidates(make(1,{LM:a}),'RM'),[b]);
  assert.deepEqual(candidates(make(1,{LM:b}),'RM'),[a,c]);
  assert.deepEqual(candidates(make(1,{LM:a,RM:b}),'RM'),[b]);
});
test('두 명 모두 양발일 때 같은 사람의 두 클래스는 한 명으로 계산',()=>{
  const state=make(2);
  state.cards.push(card(2,5,'트릭스터'));
  assert.deepEqual(candidates(state,'LM'),[]);
  assert.equal(complete(state),null);
  state.cards.push(card(6,5,'트릭스터'));
  assert.equal(candidates(state,'LM').length,3);
  assert.equal(new Set(Object.values(complete(state)).map(x=>x.pid)).size,2);
});
test('배치한 선수의 다른 클래스도 다른 자리에 중복 배치 금지',()=>{
  const state=make(0,{LM:a});
  state.cards.push(card(1,5,'스피드스터'));
  assert.deepEqual(candidates(state,'RM'),[b,c]);
});
test('조건이 바뀌어 실패해도 수동 선택은 보존',()=>{
  const state=make(2,{LM:a});
  assert.equal(complete(state),null);
  assert.deepEqual(state.picks,{LM:a});
  state.rules.윙.min=1;
  assert.deepEqual(complete(state),{LM:a,RM:b});
});
test('자동완성은 한 자리를 먼저 채워서 다른 자리가 막히면 재배정',()=>{
  const state=make(0);
  state.slots[1]={id:'ST',role:'톱'};
  state.rules.톱={min:0,traits:['트릭스터']};
  state.cards=[a,b,card(1,5,'트릭스터')];
  assert.deepEqual(complete(state),{LM:b,ST:a});
});

test('급여 조정은 수동 선수를 유지하며 양발과 금특 조건을 지킨다',()=>{
  const manual = {...a,salary:31};
  const state = make(1,{LM:manual});
  state.cards = [manual,{...b,salary:33},{...c,salary:21},
    {...card(7,5,'스피드스터'),salary:26,fit:{LM:85,RM:86}}];
  state.salaryCap = 57;
  const picks = complete(state);
  assert.equal(picks.LM,manual);
  assert.equal(picks.RM.pid,7);
  assert.equal(picks.LM.salary+picks.RM.salary,57);
});

test('포메이션에서 사라진 역할은 기존 양발 조건을 적용하지 않는다',()=>{
  const state = make();
  state.rules.톱 = {min:1,traits:['라인 브레이커']};
  assert.ok(complete(state));
});

test('포메이션을 왕복해도 저장된 양발 조건과 금특은 유지한다',()=>{
  const state=make(2);
  const single=state.slots.slice(0,1);
  const rules=forFormation(state.rules,single);
  assert.equal(rules.윙.min,1);
  assert.deepEqual(candidates({...state,slots:single,rules},'LM'),[b]);
  assert.equal(forFormation(state.rules,[]).윙.min,0);
  assert.equal(forFormation(state.rules,state.slots).윙.min,2);
  assert.deepEqual(state.rules.윙.traits,['트릭스터','스피드스터']);
});

test('일곱 역할은 등록 포지션과 무관하게 역할별 금특 OR와 양발을 함께 적용한다',()=>{
  const slots=['톱','윙','볼란치','공미','풀백','센터백','골키퍼'].map((role,i)=>({role,id:['ST','LM','LDM','CAM','LB','LCB','GK'][i]}));
  const traits=['라인 브레이커','스피드스터','커맨더','타이탄','체이서','블로커','GK 빠른 반응'];
  const rules=Object.fromEntries(slots.map(({role},i)=>[role,{min:1,traits:[traits[i],'트릭스터']}]));
  const cards=traits.map((name,i)=>card(i+1,5,name));
  const state={slots,rules,team:'한강',picks:{},cards:[...cards,a,other]};
  const result=complete(state);
  slots.forEach(({id},i)=>{
    assert.deepEqual(candidates(state,id),[cards[i]]);
    assert.equal(result[id],cards[i]);
  });
});

test('선택한 특성 팀컬러의 최소 인원을 급여 조정 후에도 유지한다',()=>{
  const state=make(1);
  state.feature={id:12,minimums:{1:1}};
  state.cards=[{...a,salary:20,colorIds:[]},{...b,salary:30,colorIds:[]},
    {...c,salary:29,colorIds:[12]},{...card(6,5,'트릭스터'),salary:26,colorIds:[12]}];
  state.salaryCap=50;
  const picks=Object.values(complete(state));
  assert.ok(picks.some(c=>c.colorIds.includes(12)));
  assert.ok(picks.some(c=>c.weak===5));
  assert.ok(picks[0].salary+picks[1].salary<=50);
  state.feature.minimums[1]=3;
  assert.equal(complete(state),null);
});
