'use strict';

// Deterministic fixtures. No network, account, scraped records or official artwork.
(() => {
  const clubs=['한강 시티','동백 유나이티드','노을 애슬레틱'];
  const names=[
    '서이든 윤바다 강유찬 이다온 정루하 송한결 고재윤 문시우 오태림 신도율 박하민 임태하 최우솔 차준혁 권한울 유해준',
    '김로하 한이준 박온유 고주원 신강윤 이태오 서도헌 송유건 민재율 남서후 천현우 오하람 정아인 문시환 안윤재 이한솔',
    '이로운 최은찬 김리안 배시원 정재하 홍주혁 강도윤 문지후 유은호 임이안 서제이 진가온 윤재하 차하준 이준호 백도현'
  ];
  const lineup=['ST','LW','RW','CAM','CDM','CM','LB','CB','CB','RB','GK','ST','LM','RM','CDM','GK'];
  const positionCodes='GK SW RWB RB RCB CB LCB LB LWB RDM CDM LDM RM RCM CM LCM LM RAM CAM LAM RF CF LF RW RS ST LS LW'.split(' ');
  const gold=['트릭스터','스피드스터','라인 브레이커','타이탄','크로스 포쳐','아크로바틱 피니셔','프레데터','레이저 슈터','2개의 심장','파이터','체이서','와일드 태클러','커맨더','블로커','GK 빠른 반응','GK 공중볼 장악','GK 데드아이'];
  const traits=[2,0,1,7,9,12,10,13,3,11,14,2,1,0,8,15];
  const colors={},teams={},cards=[],scores={},ranking={};
  const seasons=['SL','AX'];
  const effect=(type,value)=>({type,value});
  function color(id,name,category,minimums,boosts,other={}) {
    colors[id]={id,name,category,minimums,boosts,...other};
    if (category!=='enhance') teams[id]=name;
  }
  for (const [id,name,first,second] of [[10001,'금빛 물결',3,4],[10002,'은빛 물결',1,3],
    [10003,'동빛 물결',1],[10004,'백금빛 물결',4,5]]) {
    color(id,name,'enhance',second?{1:5,2:8}:{1:5},{1:[effect('ovr',first)],2:[effect('ovr',second)]});
  }
  const example={team:clubs[0],picks:{}};
  const slots=['ST','LM','RM','CAM','LDM','RDM','LB','LCB','RCB','RB','GK'];
  clubs.forEach((club,t)=>{
    const team=t+1;
    color(team,club,'affiliation',{1:3,2:6,3:8,4:11},{
      1:[effect('ovr',1)],2:[effect('ovr',2)],3:[effect('ovr',3)],
      4:[effect('ovr',4),effect('stamina',2)]
    },{kind:'club',team});
    color(20+team,club+' 공격 듀오','feature',{1:2},{1:[effect('finishing',3),effect('vision',1)]},
      {kind:'relation',icon:'l'+team});
    names[t].split(' ').forEach((name,i)=>{
      const pid=team*100+i+1;
      seasons.forEach((season,s)=>{
        const spid=(s+1)*1000000+pid;
        const pos=lineup[i];
        const stats={};
        const base=103+(pid*7)%9+s*4;
        const defender=['CB','CDM','LB','RB'].includes(pos);
        const keeper=pos==='GK';
        Object.values(TeamColors.labels).forEach((key,j)=>{
          let value=base+(pid*3+j*7)%11;
          if (j>=29) value=keeper?value+8:20+j%6;
          else if (keeper && j!==18) value-=46;
          else if (j>=19 && j<=23) value+=defender?7:-36;
          else if (j>=2 && j<=7) value+=defender?-28:7;
          else if (j===18 || j===25) value+=4;
          stats[key]=value;
        });
        const ovr=Object.fromEntries(positionCodes.map(k=>[k,TeamColors.overall(stats,k)]));
        const feature=i===0||i===1;
        const ability=gold[traits[i]];
        const prices=Object.fromEntries(Array.from({length:13},(_,j)=>[j+1,String((pid*10000+s*1800000)*2**j)]));
        cards.push({pid,spid,name,season,pos,stats,ovr,foot:i%3===1?2:1,weak:i%4===2?4:5,club:team,
          league:1,nation:1,salary:22+(i%5)+s*3,prices,gold:[ability],traits:[ability],
          summary_at:'2026-01-01T00:00:00Z',teams:feature?[team,20+team]:[team],
          profile:{clubteam_kor:club,nationality_kor:'대한민국',height:173+pid%19,weight:68+pid%13,
            n4BodyType:1+i%3,n1BodyOnly:i%2,skillmoves:keeper?0:2+i%3,internationalrep:3,
            preferredposition1:positionCodes.indexOf(pos),birthdate:(1995+i%9)+'-05-12',history:[['2022','',club,'']]}});
        scores[spid]=(65+pid%30)/10;
        if (!t && i<11 && ![5,9].includes(i) && s===i%2) example.picks[slots[i]]=spid;
      });
    });
  });
  for (const pos of ['전체',...new Set(lineup)]) {
    ranking[pos]=cards.filter(c=>pos==='전체'||c.pos===pos).sort((a,b)=>scores[b.spid]-scores[a.spid]).map(c=>c.spid);
  }
  window.squadData={sample:true,cards,teams,colors,gold,filters:{
    clubs:clubs.map((c,i)=>[i+1,c,1]),leagues:[[1,'샘플 리그']],nations:[[1,'대한민국','아시아']],
    seasons:[1,2],scores,ranking
  }};

  const svg=(width,height,body)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'">'+body+'</svg>');
  const inks=['#45f7bc','#ff937e','#8dacff'];
  const crest=c=>svg(36,36,'<path fill="'+inks[c.club-1]+'" d="M2 3h32v17L18 35 2 20z"/><path d="M10 12h16l-8 12z" fill="#172343"/>');
  const kit=c=>{
    const accent=inks[c.club-1];
    const main=c.season==='AX'?accent:'#e7edfd';
    return svg(100,100,`<path d="M34 8 17 15 1 39 20 52 26 44 23 96H77L74 44 80 52 99 39 83 15 66 8Z" fill="${main}" stroke="#0d203b" stroke-width="2"/>
      <path d="M34 8q16 20 32 0M6 35l16 11m56 0 16-11" fill="none" stroke="#1d2952" stroke-width="6"/>
      <path d="M22 17 76 55V71L14 28Z" fill="#2f4c82" opacity=".2"/>
      <text x="50" y="72" font-family="Arial,sans-serif" font-size="39" text-anchor="middle" font-weight="900" fill="#142340">${c.pid%100}</text>`);
  };
  window.squadMedia={
    example,colors:{SL:['a2fce4','ffffff'],AX:['ffda8b','ffffff']},
    face:c=>[kit(c)],club:crest,
    nation:()=>svg(36,24,'<rect width="36" height="24" fill="white"/><circle cx="18" cy="12" r="8" fill="#dc394e"/><path d="M10 12q4-5 8 0t8 0a8 8 0 0 1-16 0" fill="#124980"/>'),
    league:()=>svg(36,36,'<circle cx="18" cy="18" r="17" fill="#dee6fd"/><path d="m18 5 13 10-5 14H10L5 15Z" fill="#344677"/>'),
    frame:c=>svg(155,182,`<defs><linearGradient id="f" x2=".75" y2="1"><stop stop-color="#344677"/><stop offset=".55" stop-color="#182242"/><stop offset="1" stop-color="#090e25"/></linearGradient></defs>
      <path d="M78 9 131 24 131 153 78 173 24 153 24 24Z" fill="url(#f)" stroke="${c.season==='SL'?'#7bf0d6':'#ffc466'}" stroke-width="3"/>
      <path d="M24 105 131 30V51L24 126Z M24 131 131 56V65L24 140Z" fill="#768dee" opacity=".35"/>`),
    season:key=>svg(36,28,`<rect width="36" height="28" rx="3" fill="${key==='SL'?'#177864':'#9b5426'}"/>
      <text x="18" y="21" text-anchor="middle" fill="white" font-family="Arial" font-weight="bold" font-size="19">${key}</text>`),
    trait:name=>svg(40,44,`<path d="M20 1 39 12V32L20 43 1 32V12Z" fill="#edcb71"/>
      <text x="20" y="30" text-anchor="middle" fill="#3c321d" font-size="22" font-weight="bold">${name[0]}</text>`)
  };
  if (typeof document!=='undefined') {
    document.body.classList.add('sample');
    document.querySelector('.brand').append(Object.assign(document.createElement('small'),{textContent:'DEMO'}));
    document.querySelector('footer').replaceChildren(document.getElementById('source'),'가상 선수 · 비공식 프로젝트');
  }
})();
