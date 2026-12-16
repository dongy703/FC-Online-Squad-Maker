const {test}=require('node:test');
const assert=require('node:assert/strict');
const filter=require('./search-filter');
const Squad=require('./rules');

function fixture() {
  const f=filter.defaults();
  const card={
    pid:1,spid:1001,season:'A',name:'가상 선수',pos:'CF',foot:2,weak:5,nation:1,
    teams:['한강'],colorIds:[42],traits:['트릭스터','플레이 메이커'],gold:['트릭스터'],
    ovr:{CF:110},stats:{속력:115},salary:29,prices:{1:'3240000',8:'9600000'},
    league:2,profile:{clubteam_kor:'한강',history:[['2019','2023','서울',''],['2024','','한강','']],
      birthdate:'1999-01-01',height:180,weight:71,n4BodyType:2,n1BodyOnly:1,
      preferredposition2:1,internationalrep:3,skillmoves:3}
  };
  const env={term:'',grade:1,bonus:0,leagueByName:new Map([['서울',1],['한강',2]]),
    continents:new Map([[1,'아시아']]),scores:{1001:8.6},positions:['GK','LW']};
  return {card,env,f,pass:()=>filter.matches(card,f,env)};
}

test('이름과 클래스는 어느 순서로 입력해도 동일하게 검색한다',()=>{
  const {card,env,pass}=fixture();
  card.season='AX';
  for (const term of ['ax 가상선수','가상 선수 AX','AX가상 선수','가상·선수']) {
    env.term=filter.normalize(term);
    assert.ok(pass(),term);
  }
  env.term=filter.normalize('다른클래스 가상선수');
  assert.ok(!pass());
});

test('1조 BP 이상 카드도 강화 단계별 가격 범위에 반영한다',()=>{
  const {card}=fixture();
  assert.equal(filter.priceLimit([card]),filter.ranges.price[2]);
  card.prices[13]='1950000000000';
  assert.equal(filter.priceLimit([card]),2_000_000_000);
});

test('가격 범위를 지정하면 시세 미등록 카드를 제외하고 천 BP 경계를 정밀하게 비교한다',()=>{
  const {card,f,pass}=fixture();
  card.prices[1]='0';
  assert.ok(pass());
  f.limits.price=[0,100];
  assert.ok(!pass());
  card.prices[1]='99999';
  assert.ok(pass());
  f.limits.price=[0,9007199254741];
  card.prices[1]='9007199254741001';
  assert.ok(!pass());
  card.prices[1]='9007199254741000';
  assert.ok(pass());
});

test('클럽 경력과 소속 기간을 함께 적용한다',()=>{
  const {f,pass}=fixture();
  Object.assign(f,{league:1,club:'서울',year:2023});
  assert.ok(pass());
  f.year=2024;
  assert.ok(!pass());
  f.history=false;
  f.year=0;
  assert.ok(!pass());
  f.club='한강';f.league=2;
  assert.ok(pass());
});

test('등록 포지션 필터는 선택할 때만 적용하고 보조 포지션도 허용한다',()=>{
  const {f,pass}=fixture();
  assert.ok(pass());
  f.positions.add('LM');
  assert.ok(!pass());
  f.positions.add('LW');
  assert.ok(pass());
});

test('커스텀 금특은 별도 조건이며 세부 특성 세 칸은 OR로 검색한다',()=>{
  const {card,f,pass}=fixture();
  f.traits=['스피드스터','라인 브레이커','플레이 메이커'];
  assert.ok(pass());
  assert.ok(!Squad.matches(card,'한강',{traits:['플레이 메이커']}));
  assert.ok(Squad.matches(card,'한강',{traits:['스피드스터','트릭스터']}));
  f.traits[2]='';
  assert.ok(!pass());
});

test('강화로 변하는 OVR, 세부 스탯, 개인기와 천 BP 단위를 비교한다',()=>{
  const {env,f,pass}=fixture();
  f.limits.price=[3000,3500];
  assert.ok(pass());
  f.stars=6;
  f.abilities[0]={name:'속력',min:130};
  f.limits.ovr=[125,125];
  Object.assign(env,{grade:8,bonus:15});
  assert.ok(!pass());
  f.limits.price=[9500,9600];
  assert.ok(pass());
  f.abilities[0].min=131;
  assert.ok(!pass());
});

test('이름, 클래스, 주발, 약발, 국적, 체형, 팀컬러, 평점과 명성 필터를 조합한다',()=>{
  const {env,f,pass}=fixture();
  env.term=filter.normalize('가상선수');
  Object.assign(f,{weak:5,foot:2,body:2,special:true,rep:3,continent:'아시아',nation:1,color:42});
  f.seasons.add('A');
  Object.assign(f.limits,{score:[8.6,10],height:[180,180],weight:[60,75],birth:[1999,2000],salary:[29,30]});
  assert.ok(pass());
  f.limits.score[0]=8.7;
  assert.ok(!pass());
  f.limits.score[0]=8;
  f.foot=1;
  assert.ok(!pass());
});

test('LF와 RF의 등록 OVR이 없으면 CF 기준으로 강화 필터와 정렬을 적용한다',()=>{
  const {card,env,f,pass}=fixture();
  const low={...card,pos:'RF',ovr:{CF:109}},high={...card,pos:'LF',ovr:{CF:111}};
  Object.assign(env,{grade:8,bonus:15});
  f.limits.ovr=[125,125];
  for (const pos of ['LF','RF']) {
    card.pos=pos;
    assert.ok(pass());
    assert.ok(!filter.matches(low,f,env));
    assert.ok(!filter.matches(high,f,env));
  }
  for (const order of ['ovr','expensive']) {
    const sorted=filter.sortCards([low,card,high],()=>8,{8:15},order,2);
    assert.deepEqual(sorted,[high,card]);
  }
});

test('동일 선수 접기는 이름이 같은 다른 선수를 구분하고 정렬을 유지한다',()=>{
  const {card}=fixture();
  const other={...card,pid:2},another={...card,season:'B'};
  assert.deepEqual(filter.groupCards([card,other,another],true),[[card,another],[other]]);
  assert.equal(filter.groupCards([card,other,another],false).length,3);
});

test('첫 40장은 전체 정렬과 순서가 같고 큰 가격과 동점도 정확하게 처리한다',()=>{
  const cards=Array.from({length:1500},(_,i)=>({
    pos:'ST',ovr:{ST:100+i%7},grade:i%2+1,spid:i,
    prices:{1:String(9007199254740992n+BigInt(i%11)),2:String(i%5)}
  }));
  const bonus=[0,0,2];
  for (const order of ['ovr','expensive']) {
    const price=c=>BigInt(c.prices[c.grade]);
    const rating=c=>c.ovr.ST+bonus[c.grade];
    const expected=cards.slice().sort((a,b)=>{
      const bp=Number(price(b)-price(a)),ovr=rating(b)-rating(a);
      return order==='ovr'?ovr||bp:bp||ovr;
    });
    for (const limit of [40,Infinity]) {
      const result=filter.sortCards(cards,c=>c.grade,bonus,order,limit);
      assert.deepEqual(result,expected.slice(0,limit));
    }
  }
  assert.equal(cards[0].spid,0);
});

test('검색 생략은 적용할 일반 조건이 하나도 없을 때만 허용한다',()=>{
  const f=filter.defaults();
  assert.equal(filter.hasFilters(f),false);
  for (const change of [s=>s.weak=5,s=>s.abilities[2].name='속력',s=>s.positions.add('CF'),
    s=>s.limits.price[0]=1,s=>s.traits[1]='트릭스터',s=>s.seasons.add('AX'),s=>s.special=true]) {
    const active=filter.defaults();
    change(active);
    assert.equal(filter.hasFilters(active),true);
  }
});
