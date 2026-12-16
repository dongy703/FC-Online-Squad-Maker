'use strict';

// Compact, versioned roster data. Never serialize the entire browser state.
const SquadShare=(()=>{
  const prefix='#sl1=';
  const maxLength=8192;
  function check(ok,message='올바른 스쿼드 링크나 코드가 아닙니다.') {
    if (!ok) throw new Error(message);
  }
  function encode(state,{sample,roles,gold}) {
    const picks=Object.entries(state.picks).map(([id,spid])=>[
      id,spid,state.grades[spid]??state.level,state.photos[spid]||0
    ]);
    const rules=roles.map(role=>{
      const rule=state.rules[role];
      return [rule.min,rule.traits.map(t=>gold.indexOf(t))];
    });
    const orders=Object.entries(state.orders).map(([id,v])=>[id,+v['공격 참여도']||2,+v['수비 참여도']||2]);
    const layout=Object.entries(state.layout).map(([id,[x,y]])=>[id,x,y]);
    const changes=Object.entries(state.roleMap).map(([id,role])=>[id,roles.indexOf(role)]);
    const {수비,공격,깊이,너비}=state.tactics;
    const values=[!!sample,state.shape,state.team,state.feature,state.level,picks,rules,changes,layout,
      {수비,공격,깊이,너비},orders,state.view,state.pitchColor,!!state.goldView];
    const bytes=new TextEncoder().encode(JSON.stringify(values));
    check(bytes.length<=maxLength*3/4,'공유할 설정이 너무 많습니다.');
    return prefix+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  }
  function link(url,code) {
    const u=new URL(url);
    // Do not leak local paths, LAN/loopback addresses or private query strings.
    const host=u.hostname;
    if (!['http:','https:'].includes(u.protocol) || !host.includes('.') ||
        /(^|\.)(localhost|local)$|^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return code;
    return u.origin+u.pathname+(u.searchParams.has('sample')?'?sample':'')+code;
  }
  function decode(input,context) {
    const {sample,byId,roles,gold,teams,features,formations,lineup,bench,tactics}=context;
    const text=input.trim(),code=text.slice(text.indexOf('#'));
    check(code.startsWith(prefix));
    const raw=code.slice(prefix.length);
    check(raw.length<=maxLength && /^[A-Za-z0-9_-]+$/.test(raw));
    let values;
    try {
      const bytes=Uint8Array.from(atob(raw.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
      values=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    } catch {check(false);}
    check(Array.isArray(values) && values.length===14);
    const [demo,shape,team,feature,level,picks,rules,changes,layout,style,orders,view,pitchColor,goldView]=values;
    check(demo===!!sample,'가상 명단과 실제 명단 사이에는 스쿼드를 공유할 수 없습니다.');
    check(typeof shape==='string' && Object.hasOwn(formations,shape));
    check(team==='' || teams.includes(team),'현재 명단에 없는 소속입니다.');
    check(feature===0 || (team && features(team).some(f=>f.id===feature)),'특성 팀컬러를 확인해 주세요.');
    const grade=g=>Number.isInteger(g) && g>=0 && g<=13;
    check(grade(level) && ['normal','plain','foot'].includes(view) && typeof goldView==='boolean');
    check(typeof pitchColor==='string' && (pitchColor==='transparent' || /^#[0-9a-f]{6}$/i.test(pitchColor)));
    const ids=lineup(shape).map(s=>s.id);
    const out={shape,team,feature,level,view,pitchColor,goldView,picks:{},grades:{},photos:{},
      rules:{},layout:{},roleMap:{},orders:{},tactics:{}};
    const each=(list,width,allowed,fn)=>{
      check(Array.isArray(list) && list.length<=allowed.length);
      const seen=new Set();
      for (const row of list) {
        check(Array.isArray(row) && row.length===width && allowed.includes(row[0]) && !seen.has(row[0]));
        seen.add(row[0]);
        fn(...row);
      }
    };
    const players=new Set();
    each(picks,4,ids.concat(bench),(id,spid,g,photo)=>{
      const card=byId.get(spid);
      check(card && grade(g),'현재 명단에 없는 카드 또는 강화 등급입니다.');
      check(!players.has(card.pid),'같은 선수가 두 번 포함되어 있습니다.');
      players.add(card.pid);
      out.picks[id]=spid;
      if (g!==level) out.grades[spid]=g;
      if (photo!==0) {
        check(byId.get(photo)?.pid===card.pid);
        out.photos[spid]=photo;
      }
    });
    check(Array.isArray(rules) && rules.length===roles.length);
    rules.forEach((r,i)=>{
      check(Array.isArray(r) && r.length===2);
      const [min,traits]=r;
      check(Number.isInteger(min) && min>=0 && min<=ids.length && Array.isArray(traits));
      check(new Set(traits).size===traits.length && traits.every(t=>Number.isInteger(t) && gold[t]));
      out.rules[roles[i]]={min,traits:traits.map(t=>gold[t])};
    });
    each(changes,2,ids,(id,i)=>{
      check(Number.isInteger(i) && roles[i]);
      out.roleMap[id]=roles[i];
    });
    each(layout,3,ids,(id,x,y)=>{
      check(Number.isFinite(x) && Number.isFinite(y) && x>=8 && x<=92 && y>=11.5 && y<=88.5);
      out.layout[id]=[x,y];
    });
    check(style && typeof style==='object');
    for (const [name,allowed] of Object.entries(tactics)) {
      const v=style[name];
      check(allowed.some(a=>a===v || String(a)===v));
      out.tactics[name]=v;
    }
    each(orders,3,ids,(id,a,d)=>{
      check([1,2,3].includes(a) && [1,2,3].includes(d));
      out.orders[id]={'공격 참여도':a,'수비 참여도':d};
    });
    return out;
  }
  return {prefix,encode,decode,link};
})();
if (typeof module!=='undefined') module.exports=SquadShare;

function bindSharing() {
  const context={sample:data.sample,byId,roles,gold:data.gold,teams,features:relatedFeatures,
    formations,lineup,bench,tactics:tacticOptions};
  const dialog=$('sharing'),body=$('shareBody');
  function sheet(s) {
    const formation=lineup(s.shape);
    const entry=id=>{
      const card=byId.get(s.picks[id]);
      return card && {card,grade:s.grades[card.spid]??s.level,position:isSub(id)?card.pos:id};
    };
    const starters=formation.map(p=>entry(p.id)).filter(Boolean);
    const subs=bench.map(entry).filter(Boolean);
    const {average,ratings}=TeamColors.squad(definitions,starters,ADAPTATION);
    const {total,missing}=Market.summarize([...starters,...subs].map(e=>[e.card.spid,e.grade]),byId);
    const playerInfo=e=>e && {name:e.card.name,season:e.card.season,salary:e.card.salary,grade:e.grade,
      line:TeamColors.lineOf(e.position),pos:e.card.pos};
    return SquadImage.draw({
      slots:formation.map(p=>{
        const [x,y]=s.layout[p.id] || [p.x,p.y];
        return {id:p.id,x,y,moved:!!s.layout[p.id],...playerInfo(entry(p.id)),ovr:ratings[p.id]?.ovr};
      }),
      subs:subs.map(e=>({...playerInfo(e),ovr:TeamColors.evaluate(definitions,null,e,ADAPTATION).ovr})),
      team:s.team,shape:s.shape,average,salary:starters.reduce((n,e)=>n+e.card.salary,0)+' / '+salaryCap,
      value:missing?'시세 누락 '+missing+'명':bpLabel(total),
      source:data.sample?'가상 선수 · SQUAD LAB DEMO':'Data based on NEXON Open API · 비공식 스쿼드'
    });
  }
  function show(title,canvas,controls) {
    $('shareTitle').textContent=title;
    canvas.setAttribute('aria-label','스쿼드 이미지 미리보기');
    canvas.setAttribute('role','img');
    body.replaceChildren(canvas,controls);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  }
  function receive(value) {
    const shared=SquadShare.decode(value,context);
    const controls=node('div','shareControls');
    const load=btn('이 명단 불러오기',()=>{
      dialog.close();
      change('공유 스쿼드 불러오기',()=>{
        state={...initial(false),...shared,budget:state.budget || ''};
        tab=0;tactics=false;selectedRole='윙';
      });
      notify('공유 스쿼드를 불러왔습니다. 실행 취소로 되돌릴 수 있습니다.');
    },'green');
    controls.append(node('h3','',shared.team || '전체 소속'),node('b','',shared.shape),
      node('p','','배치와 전술, 역할 조건을 가져옵니다. 내 예산과 보관함은 유지됩니다.'),
      load,btn('현재 명단 유지',()=>dialog.close(),'secondary'));
    show('공유 스쿼드 미리보기',sheet(shared),controls);
  }
  function share() {
    const canvas=sheet(state);
    const controls=node('div','shareControls');
    const code=SquadShare.encode(state,context);
    const link=SquadShare.link(location.href,code);
    const local=link===code;
    const status=node('p','shareStatus');
    status.setAttribute('role','status');
    const field=node('input');
    field.readOnly=true;
    field.value=link;
    field.setAttribute('aria-label',local?'공유 코드':'공유 링크');
    field.onclick=()=>field.select();
    const copy=btn(local?'공유 코드 복사':'공유 링크 복사',async()=>{
      try {
        await navigator.clipboard.writeText(link);
        status.textContent='복사했습니다.';
      } catch {
        field.focus();field.select();
        status.textContent='선택된 내용을 직접 복사해 주세요.';
      }
    },'green');
    const download=btn('PNG 저장',()=>{
      canvas.toBlob(blob=>{
        if (!blob) {status.textContent='이미지를 만들 수 없습니다.';return;}
        const a=node('a');
        a.href=URL.createObjectURL(blob);
        a.download='squad-lab-'+state.shape+'.png';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      },'image/png');
    },'secondary');
    const input=node('input');
    input.placeholder='링크 또는 공유 코드 붙여넣기';
    input.setAttribute('aria-label','받은 링크 또는 공유 코드');
    input.autocomplete='off';
    const form=node('form','shareImport');
    const message=node('p','shareStatus');
    message.setAttribute('role','alert');
    form.append(node('h3','','받은 스쿼드 열기'),input,node('button','secondary','미리보기'),message);
    form.onsubmit=e=>{
      e.preventDefault();
      try {receive(input.value);}
      catch (error) {message.textContent=error.message;}
    };
    controls.append(node('h3','',local?'공유 코드':'공유 링크'),
      node('p','',local?'같은 명단을 사용하는 앱에서 코드를 붙여넣어 주세요.':'링크를 열면 적용하기 전에 명단을 확인할 수 있습니다.'),
      field,copy,download,node('p','','제목, 예산, 구독 목록은 공유되지 않습니다.'),status,form);
    show('스쿼드 공유',canvas,controls);
  }
  $('share').onclick=share;
  dialog.onclose=()=>body.replaceChildren();
  function readHash() {
    const value=location.hash;
    if (!value.startsWith('#sl')) return;
    try {history.replaceState(history.state,'',location.href.split('#')[0]);} catch {}
    try {receive(value);}
    catch (error) {notify(error.message);}
  }
  window.addEventListener('hashchange',readHash);
  readHash();
}
