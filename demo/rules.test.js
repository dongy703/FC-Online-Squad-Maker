const {test} = require('node:test');
const assert = require('node:assert/strict');
const {candidates,complete,forFormation,salaryCap} = require('./rules');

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

test('일곱 역할은 역할별 금특 OR와 양발을 함께 적용한다',()=>{
  const slots=['톱','윙','볼란치','공미','풀백','센터백','골키퍼'].map((role,i)=>({role,id:['ST','LM','LDM','CAM','LB','LCB','GK'][i]}));
  const traits=['라인 브레이커','스피드스터','커맨더','타이탄','체이서','블로커','GK 빠른 반응'];
  const rules=Object.fromEntries(slots.map(({role},i)=>[role,{min:1,traits:[traits[i],'트릭스터']}]));
  const cards=traits.map((name,i)=>card(i+1,5,name));
  cards.at(-1).pos='GK';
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

test('급여 상한은 직접 넣은 선수까지 포함하고 실패해도 배치를 건드리지 않는다',()=>{
  const manual={...a,salary:30};
  const state=make(1,{LM:manual});
  state.cards=[{...b,salary:28},{...c,salary:20}];
  state.salaryCap=57;
  assert.equal(complete(state),null);
  assert.deepEqual(state.picks,{LM:manual});
  state.salaryCap=58;
  const result=complete(state);
  assert.equal(result.LM,manual);
  assert.equal(result.RM.pid,b.pid);
  assert.equal(complete({...state,picks:result,salaryCap:57}),null);
});

test('남은 급여가 바뀌면 같은 선수의 더 좋은 클래스도 다시 비교한다',()=>{
  const state=make(0);
  const slots=Array.from({length:10},(_,i)=>({id:'P'+i,role:'윙'}));
  state.slots=[...slots,{id:'RM',role:'윙'}];
  state.picks=Object.fromEntries(slots.map(({id},i)=>[id,{...a,pid:100+i,salary:29}]));
  state.cards=[25,30,35].map((salary,i)=>({...b,spid:i+1,salary,fit:{RM:110+i}}));
  assert.equal(complete(state).RM.salary,Math.max(...[25,30,35].filter(n=>n+290<=salaryCap)));
  for (const cap of [315,320,325]) {
    const result=complete({...state,salaryCap:cap});
    assert.equal(result.RM.salary,cap-290);
  }
});

test('양발 한 명을 첫 자리에 고정하지 않고 급여와 두 자리의 OVR 합을 최적화한다',()=>{
  const state=make(1);
  state.salaryCap=50;
  state.cards=[
    {...a,salary:26,fit:{LM:110,RM:70}},
    {...b,salary:24,fit:{LM:60,RM:109}},
    {...b,pid:3,salary:25,fit:{LM:104,RM:106}},
    {...b,pid:4,salary:25,fit:{LM:103,RM:102}}
  ];
  const result=complete(state);
  assert.equal(result.LM.pid,a.pid);
  assert.equal(result.RM.pid,b.pid);
});

test('자동완성은 GK에만 골키퍼 등록을 요구하고 수동 검색에는 적용하지 않는다',()=>{
  const state=make(0);
  state.slots=[{id:'GK',role:'윙'}];
  const field={...a,salary:5,fit:{GK:40}};
  const keeper={...b,pos:'GK',salary:24,fit:{GK:115}};
  state.cards=[field,keeper];
  state.salaryCap=20;
  assert.deepEqual(candidates(state,'GK'),[field,keeper]);
  assert.equal(complete(state),null);
  state.salaryCap=24;
  assert.equal(complete(state).GK,keeper);
  state.picks.GK=field;
  assert.equal(complete(state),null);
  assert.equal(state.picks.GK,field);
});

test('상위 조합이 모두 톱과 중복돼도 최소 급여 배치를 복구한다',()=>{
  const slots=['A','B','C','D','E','F'].map(id=>({id,role:id==='F'?'톱':'윙'}));
  const state={slots,picks:{},team:'한강',salaryCap:60,
    rules:{윙:{min:0,traits:['트릭스터']},톱:{min:0,traits:['라인 브레이커']}}};
  state.cards=Array.from({length:15},(_,i)=>({
    ...card(i+1,4,'트릭스터'),spid:i+1,salary:8+i%4,
    fit:Object.fromEntries(slots.map(({id})=>[id,i===0?180:100-i]))
  }));
  for (let i=0;i<20;i++) state.cards.push({...card(1,4,'라인 브레이커'),spid:100+i,salary:10,fit:{F:100}});
  const result=complete(state);
  assert.equal(result.F.pid,1);
  assert.equal(new Set(Object.values(result).map(c=>c.pid)).size,6);
  assert.ok(Object.values(result).reduce((sum,c)=>sum+c.salary,0)<=60);
});

test('작은 조합에서는 예상 순위 256위 밖의 팀컬러 역전도 반영한다',()=>{
  const state=make(0,{RM:a});
  state.cards=Array.from({length:300},(_,i)=>({
    ...b,spid:10+i,pid:10+i,salary:20,fit:{LM:i===299?109:110}
  }));
  state.evaluate=p=>p.LM.fit.LM+(p.LM.spid===309?4:0);
  const result=complete(state);
  assert.equal(result.LM.spid,309);
  assert.equal(result.RM,a);
});

test('BP 예산은 직접 넣은 선수와 후보 비용까지 빼고, 1 BP 초과와 시세 누락을 거른다',()=>{
  const fixed={...a,salary:20,bp:9007199254740993n};
  const state={...make(1,{LM:fixed}),bpCap:9007199254741093n,benchBP:10n,price:c=>c.bp};
  const allowed={...b,salary:30,bp:90n};
  state.cards=[allowed,...[null,91n].map(bp=>({...c,weak:5,bp,fit:{RM:150}}))];
  assert.equal(complete(state).RM,allowed);
  assert.equal(complete({...state,bpCap:state.bpCap-1n}),null);
  assert.equal(complete({...state,benchBP:null}),null);
  assert.equal(complete({...state,picks:{LM:{...fixed,bp:null}}}),null);
  assert.deepEqual(state.picks,{LM:fixed});
});

test('한 선수의 비싼 시즌과 저렴한 시즌을 함께 고려해 급여와 BP를 동시에 지킨다',()=>{
  const state={...make(1),salaryCap:50,bpCap:80n,price:c=>c.bp};
  const budgetCard={...a,salary:25,spid:12,bp:30n,fit:{LM:105,RM:70}};
  state.cards=[{...budgetCard,spid:11,bp:31n,fit:{LM:150,RM:110}},budgetCard,
    {...b,spid:13,salary:25,bp:50n,fit:{LM:60,RM:110}},
    {...b,spid:14,salary:26,bp:20n,fit:{LM:65,RM:130}}];
  const result=complete(state);
  assert.equal(result.LM,budgetCard);
  assert.equal(result.RM.spid,13);
  assert.equal(complete({...state,bpCap:79n}),null);
  assert.equal(complete({...state,bpCap:0n}),null);
});

test('큰 명단에서도 같은 급여의 저가 후보와 양발, 특성 인원, GK를 보존한다',()=>{
  const slots=['ST','LM','RM','GK'].map(id=>({id,role:id==='GK'?'골키퍼':'윙'}));
  const state={...make(1),slots,salaryCap:80,bpCap:800n,price:c=>c.bp,
    feature:{id:12,minimums:{1:2}},cards:[]};
  state.rules.골키퍼={min:0,traits:[]};
  for (let i=0;i<3400;i++) state.cards.push({...a,pid:100+i,spid:100+i,salary:20,bp:510n,
    colorIds:[12],weak:5,fit:{ST:160,LM:160,RM:160,GK:160}});
  for (let i=0;i<4;i++) state.cards.push({...b,pid:i+1,spid:i+1,salary:20,bp:200n,
    colorIds:i<2?[12]:[],pos:i===3?'GK':'LW',weak:i===1?5:4,fit:{ST:100,LM:100,RM:100,GK:100}});
  const result=complete(state);
  assert.equal(result.GK.pid,4);
  assert.equal(new Set(Object.values(result).map(c=>c.pid)).size,4);
  assert.equal(Object.values(result).reduce((v,c)=>v+c.bp,0n),800n);
  assert.equal(complete({...state,bpCap:799n}),null);
});

test('두 상한과 중복 시즌이 있는 고정 표본에서 해의 존재를 독립적인 전수 탐색과 대조한다',()=>{
  let seed=725;
  const rand=n=>((seed=(1664525*seed+1013904223)>>>0)>>>8)%n;
  const slots=['GK','ST','LM','RM'].map((id,i)=>({id,role:i<2?'톱':'윙'}));
  for (let k=0;k<80;k++) {
    const cards=Array.from({length:12},(_,i)=>({
      pid:rand(8),spid:i+1,pos:i<3?'GK':'ST',weak:rand(2)+4,salary:rand(12)+10,
      bp:rand(10)?BigInt(1+rand(30)):null,colorIds:rand(2)?[12]:[],
      fit:{GK:rand(80),ST:rand(80),LM:rand(80),RM:rand(80)}
    }));
    const min=rand(3),cost=50+rand(20),bp=BigInt(35+rand(40)),target=rand(4);
    function valid(list) {
      return list[0].pos==='GK' && new Set(list.map(c=>c.pid)).size===4 &&
        list.filter(c=>c.colorIds.includes(12)).length>=target &&
        list.slice(0,2).filter(c=>c.weak===5).length>=min &&
        list.slice(2).some(c=>c.weak===5) && list.every(c=>c.bp!=null) &&
        list.reduce((n,c)=>n+c.salary,0)<=cost && list.reduce((n,c)=>n+c.bp,0n)<=bp;
    }
    const possible=cards.slice(0,3).some(a=>cards.some(b=>cards.some(c=>cards.some(d=>valid([a,b,c,d])))));
    const result=complete({slots,cards,picks:{},salaryCap:cost,bpCap:bp,price:c=>c.bp,
      rules:{톱:{min,traits:[]},윙:{min:1,traits:[]}},feature:{id:12,minimums:{1:target}}});
    assert.equal(!!result,possible,'표본 '+k);
    if (result) assert.ok(valid(slots.map(s=>result[s.id])));
  }
});

test('큰 조합에서는 두 자리의 급여를 다시 나눠 보너스가 높은 조합을 찾는다',()=>{
  const slots=['A','B','C','D','E'].map(id=>({id,role:id}));
  const rules=Object.fromEntries(slots.map(({id})=>[id,{min:0,traits:[id]}]));
  const cards=slots.flatMap(({id},i)=>Array.from({length:5},(_,j)=>{
    const salary=i===0 && j===1?31:i===1 && j===4?29:30;
    const score=i===0 && j>0?99:i===1 && j===4?99:100;
    return {...card(i*5+j+1,5,id),salary,fit:{[id]:score}};
  }));
  const evaluate=p=>slots.reduce((v,{id})=>v+p[id].fit[id],0)+(p.A.pid===2?4:0);
  const picks=complete({slots,picks:{},rules,cards,evaluate,salaryCap:150});
  assert.equal(picks.A.pid,2);
  assert.equal(picks.B.pid,10);
  assert.equal(evaluate(picks),502);
});
