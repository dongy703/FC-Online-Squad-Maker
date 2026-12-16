const {test}=require('node:test');
const assert=require('node:assert/strict');
const share=require('./share');
const context={
  sample:true,roles:['톱','윙'],gold:['트릭스터','블로커'],
  formations:{'4-4-2':''},lineup:()=>[{id:'ST'},{id:'LM'}],bench:['SUB1'],
  byId:new Map([[1,{pid:3}],[2,{pid:4}],[3,{pid:3}],[4,{pid:5}]]),
  teams:['한강'],features:()=>[{id:2}],tactics:{공격:['빠른 빌드업'],깊이:[1,2,3]}
};
function fixture(){
  return {shape:'4-4-2',team:'한강',feature:2,level:3,picks:{ST:1,LM:2,SUB1:4},
    grades:{1:0,2:13},photos:{1:3},layout:{LM:[12.25,74]},roleMap:{LM:'톱'},
    rules:{톱:{min:1,traits:['트릭스터']},윙:{min:0,traits:[]}},
    tactics:{공격:'빠른 빌드업',깊이:3},orders:{ST:{'공격 참여도':3,'수비 참여도':1}},
    view:'normal',goldView:false,pitchColor:'#1abcde'};
}

test('공유는 후보, 개별 강화, 역할·전술·위치를 보존하며 제목과 예산은 제외한다',()=>{
  const state=fixture();
  const code=share.encode(state,context);
  assert.equal(share.encode({...state,title:'비밀',budget:'50000',bookmarks:[1]},context),code);
  assert.match(code,/^#sl1=[A-Za-z0-9_-]+$/);
  const link=share.link('https://example.org/path/?sample&other=secret#old',code);
  assert.equal(link,'https://example.org/path/?sample'+code);
  assert.deepEqual(share.decode(link,context),state);
  assert.deepEqual(share.decode(code,context),state);
});

test('로컬 파일과 내부 주소에서는 사용자 경로가 없는 공유 코드만 만든다',()=>{
  for(const u of ['file:///C:/private/demo/index.html','http://localhost:8080/',
    'http://127.0.0.1:5000/','http://192.168.1.8/','http://[::1]/']){
    assert.equal(share.link(u,'#sl1=abc'),'#sl1=abc');
  }
});

test('잘못된 링크와 명단 혼용, 다른 시즌 중복, 조작된 값은 적용 전에 거부한다',()=>{
  const code=share.encode(fixture(),context);
  assert.throws(()=>share.decode(code,{...context,sample:false}));
  for(const raw of ['https://example.org','#sl3=X','#sl1=','bad','#sl1='+('a'.repeat(8200))]){
    assert.throws(()=>share.decode(raw,context));
  }
  for (const change of [
    x=>x.shape='__proto__',x=>x.team='다른 소속',x=>x.feature=999,
    x=>x.grades[1]=14,x=>x.picks.SUB1=3,x=>x.picks.ST=123,x=>x.picks.extra=1,
    x=>x.photos[1]=2,x=>x.roleMap.LM='잘못된 역할',x=>x.layout.ST=[-1,1],
    x=>x.rules.톱.min=30,x=>x.rules.윙.traits=['미등록'],x=>x.pitchColor='url(other)',
    x=>x.orders.ST['공격 참여도']=4,x=>x.tactics.깊이=99
  ]) {
    const state=fixture();change(state);
    assert.throws(()=>share.decode(share.encode(state,context),context));
  }
});
