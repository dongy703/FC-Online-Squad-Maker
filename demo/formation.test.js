const {test}=require('node:test');
const assert=require('node:assert/strict');
const Squad=require('./rules');
const TC=require('./team-colors');
const Market=require('./market');
const Share=require('./share');
const Image=require('./squad-image');

global.window={};
global.TeamColors=TC;
require('./sample');
const {cards,teams,colors,gold}=window.squadData;
delete global.window;
delete global.TeamColors;
const byId=new Map(cards.map(c=>[c.spid,c]));
for (const c of cards) {
  c.colorIds=c.teams;
  c.teams=c.colorIds.map(id=>teams[id]);
}

test('가상 명단으로 전체 포메이션의 조합, 18명 공유 및 이미지 배치를 대조한다',()=>{
  const {formations,lineup,roles,bench,salaryCap}=Squad;
  assert.equal(Object.keys(formations).length,13);
  const team=teams[1],feature=colors[21],price=c=>Market.price(c,1);
  const context={sample:true,formations,lineup,roles,bench,byId,gold,teams:[team],
    features:()=>[feature],tactics:{공격:['밸런스'],수비:['밸런스'],깊이:[5],너비:[5]}};
  for (const shape of Object.keys(formations)) {
    const slots=lineup(shape),rules=Squad.defaultRules();
    assert.equal(new Set(slots.map(s=>s.id)).size,11,shape);
    for (const s of slots) assert.ok(roles.includes(s.role));
    const {points,scale}=Image.positions(slots);
    assert.equal(scale,1,shape);
    for (const [i,p] of points.entries()) {
      for (const q of points.slice(i+1))
        assert.ok(Math.abs(p.x-q.x)>=158 || Math.abs(p.y-q.y)>=141,shape);
    }
    const manual=cards.find(c=>c.pos==='GK');
    const picks={GK:manual};
    const bpCap=27000000n;
    const scoring=TC.scoring(colors,slots,()=>1,5,colors[1],feature);
    const result=Squad.complete({slots,rules,team,feature,picks,cards,bpCap,price,...scoring});
    assert.ok(result,shape);
    assert.equal(result.GK,manual);
    assert.deepEqual(picks,{GK:manual});
    const xi=Object.values(result);
    assert.equal(xi.length,11);
    assert.ok(xi.reduce((sum,c)=>sum+price(c),0n)<=bpCap);
    assert.ok(xi.reduce((sum,c)=>sum+c.salary,0)<=salaryCap);
    assert.ok(xi.filter(c=>c.colorIds.includes(feature.id)).length>=feature.minimums[1]);
    const used=new Set(xi.map(c=>c.pid));
    assert.equal(used.size,11);
    const state={shape,team,feature:feature.id,level:1,rules,grades:{},photos:{},roleMap:{},
      picks:Object.fromEntries(slots.map(({id})=>[id,result[id].spid])),layout:{},orders:{},
      tactics:{공격:'밸런스',수비:'밸런스',깊이:5,너비:5},view:'normal',pitchColor:'transparent',goldView:false};
    for(const id of bench){
      const c=cards.find(c=>!used.has(c.pid));
      used.add(c.pid);
      state.picks[id]=c.spid;
      state.grades[c.spid]=id==='SUB1'?0:8;
    }
    const code=Share.encode(state,context);
    assert.deepEqual(Share.decode(code,context),state,shape);
  }
});
