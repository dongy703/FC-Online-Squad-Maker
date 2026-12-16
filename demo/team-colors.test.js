const {test} = require('node:test');
const assert = require('node:assert/strict');
const TC = require('./team-colors');
const stats = Object.fromEntries(Object.values(TC.labels).map(name=>[name,100]));
const positions = ['ST','LM','CAM','RM','LDM','RDM','LB','LCB','RCB','RB','GK'];
const make = (n,g=1,ids=[]) => positions.slice(0,n).map(position=>({
  position,grade:g,card:{stats,colorIds:ids}
}));
const effect = (type,value) => ({type,value});
const color = (id,category,minimums,boosts)=>({id,category,minimums,boosts});
const grade = (id,first,second) => color(id,'enhance',{1:5,2:8},
  {1:[effect('ovr',first)],2:[effect('ovr',second)]});
const defs = {
  1:color(1,'affiliation',{1:3,2:6,3:8,4:11},{
    1:[effect('ovr',1)],2:[effect('ovr',3)],3:[effect('ovr',3),effect('reactions',2)],
    4:[effect('ovr',4),effect('reactions',3),effect('positioning',3)]
  }),
  2:color(2,'feature',{1:2},{1:[effect('finishing',3)]}),
  3:color(3,'feature',{1:2},{1:[effect('crossing',3)]}),
  10001:grade(10001,3,4),10002:grade(10002,1,3),
  10003:color(10003,'enhance',{1:5},{1:[effect('ovr',1)]}),
  10004:grade(10004,4,5)
};

test('요약은 정수 경계에서 1을 잃지 않고 실제 소수점만 버린다',()=>{
  for (let n=1;n<=200;n++) {
    const uniform=Object.fromEntries(Object.keys(stats).map(k=>[k,n]));
    for (const keeper of [true,false]) {
      assert.deepEqual(Object.values(TC.summary(uniform,keeper)),Array(6).fill(n));
    }
  }
  assert.equal(TC.summary({...stats,속력:101},false).스피드,100);
  assert.equal(TC.summary({...stats,속력:102},false).스피드,101);
});

test('라인별 요약은 실제 배치 위치와 보너스 적용 후 능력치를 사용한다',()=>{
  const entries=make(11,5,[1]);
  entries[0].position='LS';
  entries[1].card.profile={height:181,weight:79};
  entries[2].card.profile={height:183,weight:81};
  const {ratings}=TC.squad(defs,entries,5);
  const [attack,midfield,defense,keeper]=TC.lineAverages(entries,ratings);
  assert.deepEqual(attack.positions,['LS']);
  assert.deepEqual(midfield.positions,['LM','CAM','RM','LDM','RDM']);
  assert.deepEqual(defense.positions,['LB','LCB','RCB','RB']);
  assert.equal(midfield.height,182);
  assert.equal(midfield.weight,80);
  assert.equal(attack.ovr,ratings.LS.ovr);
  // 기본 100 + 5강 6 + 적응도 4 + 소속 4 + 은빛 물결 3
  assert.equal(attack.stats.스피드,117);
  assert.equal(keeper.stats.다이빙,ratings.GK.stats['GK 다이빙']);
  assert.deepEqual(TC.lineAverages([],{}).map(g=>g.ovr),[0,0,0,0]);
});

test('자동완성은 표시되는 필드 평균을 우선하고 동률일 때 GK 포함 합계를 비교한다',()=>{
  const slots=positions.map(id=>({id}));
  const {rank}=TC.scoring(defs,slots,()=>1,5);
  assert.ok(rank(1360,60)>rank(1429,130));
  assert.ok(rank(1430,130)>rank(1429,120));
});

test('특성 인원 조건을 바꿔도 혼합 강화 자동완성 점수는 동일한 선발의 화면 OVR과 일치한다',()=>{
  const entries=make(11,1,[1,2,3]);
  const slots=positions.map(id=>({id}));
  for (const {card,position} of entries) {
    card.grade=[3,5,8,11,13][positions.indexOf(position)%5];
    card.stats={...stats,속력:116,가속력:115,'골 결정력':113,크로스:119};
  }
  const picks=Object.fromEntries(entries.map(e=>[e.position,e.card]));
  const actual=TC.squad(defs,entries.map(e=>({...e,grade:e.card.grade})),5);
  for (const target of [0,2,3]) {
    const scoring=TC.scoring(defs,slots,c=>c.grade,5,defs[1],defs[target]);
    const sum=Object.values(actual.ratings).reduce((n,v)=>n+v.ovr,0);
    assert.equal(scoring.evaluate(picks),scoring.rank(sum,actual.ratings.GK.ovr));
  }
});

test('같은 급여라도 기존 선수까지 강화 팀컬러가 발동하는 조합을 선택한다',()=>{
  const {complete}=require('./rules');
  const slots=positions.slice(0,5).map(id=>({id,role:'공통'}));
  const card=(pid,grade,base=100)=>({pid,spid:pid,grade,salary:25,weak:4,colorIds:[],
    stats:Object.fromEntries(Object.keys(stats).map(k=>[k,base])),
    fit:Object.fromEntries(positions.map(pos=>[pos,base]))});
  const picks=Object.fromEntries(slots.slice(0,4).map(({id},i)=>[id,card(i+1,5)]));
  const cards=[card(5,1,108),card(6,5,101)];
  const scoring=TC.scoring(defs,slots,c=>c.grade,5);
  assert.ok(scoring.rating(cards[0],'LDM')>scoring.rating(cards[1],'LDM'));
  const result=complete({slots,picks,cards,rules:{공통:{min:0,traits:[]}},salaryCap:125,...scoring});
  assert.equal(result.LDM,cards[1]);
  assert.equal(result.ST,picks.ST);
});

test('마지막 한 자리는 3천 장 중 사전 순위가 낮아도 다른 선수의 보너스를 함께 반영한다',()=>{
  const slots=positions.slice(0,5).map(id=>({id,role:'공통'}));
  const picks=Object.fromEntries(slots.slice(0,4).map(({id},i)=>[id,
    {pid:i+1,spid:i+1,stats,grade:5,salary:25,weak:4,colorIds:[],ovr:{[TC.aliases[id]||id]:100}}]));
  const stats2=Object.fromEntries(Object.keys(stats).map(k=>[k,102]));
  const cards=Array.from({length:3000},(_,i)=>({pid:100+i,spid:100+i,stats:stats2,
    salary:25,grade:1,weak:4,colorIds:[],ovr:{CDM:102}}));
  const last=cards.at(-1);
  Object.assign(last,{grade:5,stats:Object.fromEntries(Object.keys(stats).map(k=>[k,93])),ovr:{CDM:93}});
  const scoring=TC.scoring(defs,slots,c=>c.grade,5);
  const result=require('./rules').complete({slots,picks,cards,rules:{공통:{min:0,traits:[]}},...scoring});
  assert.equal(result.LDM.pid,last.pid);
});

test('한 자리 교체 점수가 골키퍼, 특수 소속, 강화, 특성까지 전체 재계산과 일치한다',()=>{
  const slots=positions.map(id=>({id}));
  const colors={...defs,90000000:color(90000000,'affiliation',{1:3},{1:[effect('ovr',5)]})};
  const picks=Object.fromEntries(slots.map(({id},i)=>[id,{stats,colorIds:[1,90000000,i%2?2:3],club:i%4,grade:i+1}]));
  const {evaluate,replacements}=TC.scoring(colors,slots,c=>c.grade,5);
  for (const {id} of slots) {
    const score=replacements(picks,id);
    for (let i=0;i<80;i++) {
      const card={stats:{...stats,속력:90+i},colorIds:[90000000,...(i%2?[1,2]:[3])],club:i%4,grade:i%14};
      assert.equal(score(card),evaluate({...picks,[id]:card}),id+' '+i);
    }
  }
});

test('국가 이름의 일부가 들어간 클럽 특성은 국가 대표팀 목록과 분리한다',()=>{
  const features=[
    {name:'2026 가상국',icon:'l100'}, {name:'가상국 듀오',icon:'l200'},
    {name:'전설의 동료',icon:'l200'}, {name:'동백 가상국인 듀오',icon:'l300'},
    {name:'동백 황금 세대',icon:'l300'}
  ];
  assert.deepEqual(TC.relatedFeatures({kind:'nation',name:'가상국'},features),features.slice(0,3));
  assert.deepEqual(TC.relatedFeatures({kind:'club',team:300},features),features.slice(3));
});

test('소속 단계는 선발의 해당 선수만 센다',()=>{
  for (const [n,lv] of [[2,0],[3,1],[5,1],[6,2],[7,2],[8,3],[10,3],[11,4]]) {
    const group=make(n,1,[1]);
    assert.equal(TC.squad(defs,group,1).ratings.ST.chosen.affiliation?.lv||0,lv);
  }
  const team=make(11,1,[1]);
  team[10].card.colorIds=[];
  const {ratings}=TC.squad(defs,team,1);
  assert.equal(ratings.ST.chosen.affiliation.lv,3);
  assert.equal(ratings.GK.ovr,100);
});

test('강화 인원 합산과 등급별 최상위 효과는 별도 계산한다',()=>{
  const team=make(11);
  [11,11,11,11,11,8,8,8,5,5,3].forEach((g,i)=>team[i].grade=g);
  const {ratings}=TC.squad(defs,team,5);
  assert.equal(ratings.ST.ovr,100+4+21+4);
  assert.equal(ratings.LB.ovr,100+4+15+4);
  assert.equal(ratings.RCB.ovr,100+4+6+3);
  assert.equal(ratings.GK.ovr,100+4+2+1);
  assert.equal(TC.squad(defs,make(4,13),1).ratings.ST.ovr,127);
  assert.equal(TC.squad(defs,make(8,13),1).ratings.ST.ovr,132);
});

test('0강부터 13강까지 단일 카드의 강화 보정과 0강의 팀컬러 집계',()=>{
  const expected=[97,100,101,102,104,106,108,111,115,117,119,121,124,127];
  for(const [grade,ovr] of expected.entries()) {
    assert.equal(TC.squad(defs,make(1,grade),1).ratings.ST.ovr,ovr);
  }
  const squad=TC.squad(defs,make(11,0,[1]),1);
  assert.equal(squad.ratings.ST.chosen.affiliation.lv,4);
  assert.equal(squad.ratings.ST.chosen.enhance,undefined);
});

test('겹치는 특성은 포지션별로 하나만 적용하며 같은 명단에서도 대상별로 달라진다',()=>{
  const group=make(3,1,[2,3]);
  const auto=TC.squad(defs,group,1);
  assert.equal(auto.ratings.ST.chosen.feature.id,2);
  assert.equal(auto.ratings.LM.chosen.feature.id,3);
  assert.equal(auto.ratings.ST.stats['크로스'],100);
  assert.equal(auto.ratings.ST.stats['골 결정력'],103);
  assert.equal(auto.ratings.LM.stats['크로스'],103);
  assert.equal(auto.ratings.LM.stats['골 결정력'],100);
  assert.equal(TC.squad(defs,group.slice(0,1),1).ratings.ST.chosen.feature,undefined);
});

test('같은 OVR 기여도에서는 전체 보너스와 명단 순서에 따라 실제 스탯을 구분한다',()=>{
  const features={
    11:{...color(11,'feature',{1:2},{1:[effect('marking',3)]}),name:'이전 시즌'},
    12:{...color(12,'feature',{1:2},{1:[effect('crossing',3)]}),name:'최근 시즌'},
    13:{...color(13,'feature',{1:3},{1:[effect('balance',2),effect('curve',2)]}),name:'공동 기록'}
  };
  const entries=make(3);
  entries[2].position='GK';
  const keeper=()=>TC.squad(features,entries,1).ratings.GK;
  entries[0].card.colorIds=[11,12];
  entries[2].card.colorIds=[11,12];
  assert.equal(keeper().chosen.feature.id,12);
  entries[0].card.colorIds=[12];
  entries[1].card.colorIds=[11];
  assert.equal(keeper().chosen.feature.id,11);
  assert.equal(keeper().stats['대인 수비'],103);
  assert.equal(keeper().stats['크로스'],100);
  for (const row of entries) row.card.colorIds.push(13);
  assert.equal(keeper().chosen.feature.id,13);
  assert.equal(keeper().stats['밸런스'],102);
  assert.equal(keeper().ovr,100);
});

test('평균은 필드 선수 기준이며 0.9도 내림하고 비어 있는 자리는 세지 않는다',()=>{
  const entries=make(11);
  entries[0].grade=9;
  entries[1].grade=3;
  entries[10].grade=13;
  assert.equal(TC.squad({},entries,1).average,101);
  assert.equal(TC.squad({},entries.slice(0,2),1).average,109);
  assert.equal(TC.squad({},entries.slice(-1),1).average,0);
});

test('가중합과 보너스 합계가 같을 때 단일 항목 기여도가 큰 효과가 선택된다',()=>{
  const features={
    21:{...color(21,'feature',{1:2},{1:[effect('ballcontrol',3),effect('balance',2)]}),name:'가'},
    22:{...color(22,'feature',{1:2},{1:[effect('ballcontrol',2),effect('shortpassing',2),effect('agility',1)]}),name:'나'}
  };
  const team=make(3);
  team[0].card.colorIds=[21,22];
  team[1].card.colorIds=[21];
  team[2].card.colorIds=[22];
  for (const order of [team,team.slice().reverse()]) {
    const striker=TC.squad(features,order,5).ratings.ST;
    assert.equal(striker.chosen.feature.id,21);
    assert.equal(striker.stats['볼 컨트롤'],107);
  }
});

test('세 종류를 합친 후에 소수점을 버리고, 팀 평균은 GK를 제외한다',()=>{
  const team=make(11,8,[1,2]);
  team[10].grade=1;
  const {ratings,average}=TC.squad(defs,team,5);
  const st=ratings.ST;
  const base = 100 + 15 + 4 + 4 + 4; // base, grade, adaptation, affiliation, enhancement
  assert.equal(st.stats['골 결정력'],base+3);
  assert.equal(st.stats['위치 선정'],base+3);
  assert.equal(st.ovr,base+Math.floor((3*18+3*13+3*8)/100));
  assert.equal(average,Math.floor(positions.slice(0,10).reduce((n,id)=>n+ratings[id].ovr,0)/10));
  assert.equal(TC.squad(defs,[team[10]],5).average,0);
});

test('배치 미리보기는 한 명만 추가하고, 후보는 보너스를 받지 않는다',()=>{
  const team=make(8,8,[1,2]);
  const counts=TC.count(team);
  const v=TC.evaluate(defs,counts,team[0],5);
  assert.deepEqual(v,TC.squad(defs,team,5).ratings.ST);
  assert.equal(TC.evaluate(defs,null,team[0],5).ovr,119);
  assert.equal(counts.get(1),8);
});

test('다른 소속과 가상 리그 선수를 단일 팀으로 묶지 않는다',()=>{
  const single={90000000:{...defs[1],id:90000000}};
  const team=make(3,1,[90000000]);
  team.forEach((e,i)=>e.card.club=i+1);
  assert.equal(TC.squad(single,team,1).ratings.LM.ovr,100);
  team.forEach(e=>{e.card.club=7;e.card.league=2028;});
  assert.equal(TC.squad(single,team,1).ratings.LM.ovr,100);
});

test('데이터에 포함된 모든 카드의 포지션별 기준값을 다시 계산한다',()=>{
    global.window={};
    if (require('node:fs').existsSync(__dirname+'/players.local.js')) {
      require('./players.local.js');
    } else {
      global.TeamColors=TC;
      require('./sample.js');
      delete global.TeamColors;
    }
    const {cards}=window.squadData;
    delete global.window;
    assert.ok(cards.length>0);
    for (const card of cards) {
      const registered=TC.registeredOvr(card);
      assert.ok(Number.isFinite(registered),card.spid+' '+card.pos);
      assert.equal(registered,TC.overall(card.stats,card.pos),card.spid+' '+card.pos);
      for (const [pos,ovr] of Object.entries(card.ovr)) {
        assert.equal(TC.overall(card.stats,pos),ovr,card.spid+' '+pos);
      }
    }
  });
