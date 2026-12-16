'use strict';

const Market=(()=>{
  const ttl=15*60*1000;
  const day=(ms=Date.now())=>new Date(ms+9*3600000).toISOString().slice(0,10);
  const key=rows=>rows.map(([id,g])=>id+'@'+g).sort().join(',');
  // Grade zero is explicitly excluded. A zero quote for a tradable grade
  // means that we do not know its price, even when other grades have data.
  function price(card,grade) {
    if (grade===0) return 0n;
    const value=BigInt(card.prices[grade] || 0);
    return value>0n?value:null;
  }
  function parseBudget(text) {
    if (!text.trim()) return null;
    let rest=text.trim().replace(/\s*BP$/i,'').trim();
    const invalid=()=>{throw new RangeError('예산을 정수 BP 또는 1조 2500억 형식으로 입력해 주세요.');};
    if (!rest || rest.length>64) invalid();
    let total=0n,previous=20;
    while (rest) {
      const match=/^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*([경조억만]?)/.exec(rest);
      if (!match) invalid();
      const [,integer,fraction='',unit]=match;
      const digits={'':0,만:4,억:8,조:12,경:16}[unit];
      if (digits>=previous || fraction.length>digits) invalid();
      total+=BigInt(integer.replaceAll(',','')+fraction.padEnd(digits,'0'));
      previous=digits;
      rest=rest.slice(match[0].length).trimStart();
    }
    return total;
  }
  function summarize(rows,byId) {
    let known=0n,missing=0;
    for (const [id,g] of rows) {
      const value=price(byId.get(id),g);
      if (value==null) missing++;
      else known+=value;
    }
    return {known,missing,total:missing?null:known};
  }
  function week(days={},now=Date.now()) {
    return Array.from({length:7},(_,i)=>{
      const date=day(now-(7-i)*86400000);
      const entry=days[date];
      const value=BigInt(entry?.[0] || 0);
      return {date,price:value>0n?value:null,source:entry?.[1]};
    });
  }
  function compare(total,days,now) {
    const points=week(days,now);
    const values=points.filter(p=>p.price!=null).map(p=>p.price);
    const change=p=>total==null || p.price==null?null:total-p.price;
    return {points,yesterday:change(points[6]),lastWeek:change(points[0]),
      high:values.length?values.reduce((a,b)=>a>b?a:b):null,
      low:values.length?values.reduce((a,b)=>a<b?a:b):null};
  }

  // Only fictional cards use a deterministic example series.
  function example(rows,byId,now=Date.now()) {
    const days={};
    if (summarize(rows,byId).missing) return {days};
    for (const [i,{date}] of week({},now).entries()) {
      const total=rows.reduce((sum,[id,g])=>{
        const bp=BigInt(byId.get(id).prices[g] || 0);
        const percent=BigInt([95,97,93,100,104,99,102][i]+id%5-2);
        return sum+bp*percent/100n;
      },0n);
      days[date]=[total.toString(),'sample'];
    }
    return {days,stamp:Math.floor(now/1000)};
  }

  function client(request,update) {
    const cache=new Map();
    function read(rows) {
      const record=cache.get(key(rows));
      return record || {};
    }
    function remember(rows,record) {
      const id=key(rows);
      cache.set(id,record);
      if (cache.size>32) {
        for (const [k,v] of cache) if (!v.pending && k!==id) {cache.delete(k);break;}
      }
    }
    async function load(rows,force=false) {
      if (!rows.some(([,grade])=>grade>0) || !request) return;
      const record=read(rows);
      const now=Date.now();
      const interval=record.error || record.stale?60000:ttl;
      if (record.pending || record.retryAt>now || (!force && record.checked && now-record.checked<interval &&
          day(record.checked)===day(now))) return;
      remember(rows,record);
      record.pending='시세 조회 중';
      record.error=false;
      record.retryAt=0;
      update(rows,record);
      try {
        const first=await request(rows,force?'refresh':'quote');
        Object.assign(record,first);
        if (first.supplement) {
          record.pending='이전 시세 조회 중';
          update(rows,record);
          const filled=await request(rows,'history');
          Object.assign(record,filled);
        }
      } catch (error) {
        record.error=true;
        if (Number.isFinite(error?.retryAfter) && error.retryAfter>0) record.retryAt=Date.now()+error.retryAfter*1000;
      } finally {
        record.pending='';
        record.checked=record.error || record.stale?Date.now():record.stamp*1000;
        update(rows,record);
      }
    }
    return {load,read,remember};
  }
  function changes(data) {
    const box=node('span','bpChanges');
    for (const [label,delta] of [['1일 전 대비',data.yesterday],['7일 전 대비',data.lastWeek]]) {
      const item=node('span','bpCompare',label);
      const direction=delta==null?'':delta>0n?'rise':delta<0n?'fall':'flat';
      const amount=delta==null?null:delta<0n?-delta:delta;
      item.append(node('b',direction,amount==null?'—':fmt(amount)+(delta>0n?' ▲':delta<0n?' ▼':' −')));
      item.title=amount==null?'비교할 날짜의 시세가 없습니다.':delta.toLocaleString('ko-KR')+' BP';
      box.append(item);
    }
    return box;
  }

  function chart(data) {
    const {points,low,high}=data;
    const box=node('section','bpChart');
    box.setAttribute('aria-label','최근 7일 시세');
    if (low==null) {
      box.append(node('p','chartEmpty','표시할 일별 시세가 없습니다.'));
      return box;
    }
    const extremes=node('div','bpExtremes');
    for (const [label,value,color,arrow] of [['최고',high,'rise','▲'],['최저',low,'fall','▼']]) {
      const el=node('span','',label);
      el.append(node('b','',fmt(value)),node('i',color,arrow));
      el.title=value.toLocaleString('ko-KR')+' BP';
      extremes.append(el);
    }
    const plot=node('div','bpPlot');
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 700 170');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    const line=document.createElementNS(ns,'path');
    line.setAttribute('vector-effect','non-scaling-stroke');
    let path='',previous=false;
    const readout=node('div','bpReadout');
    readout.setAttribute('aria-live','polite');
    const source={squad:'스쿼드 메이커',center:'데이터센터 합산',sample:'가상 시세'};
    let active;
    for (const [index,p] of points.entries()) {
      const x=index*100+50;
      const y=p.price==null?null:high===low?85:150-130*Number(p.price-low)/Number(high-low);
      const label=p.date.slice(5).replace('-','.');
      const amount=p.price==null?'기록 없음':p.price.toLocaleString('ko-KR')+' BP';
      const button=btn(label,select,'bpPoint');
      button.setAttribute('aria-label',p.date+' '+amount+' '+(source[p.source]||''));
      function select() {
        active?.classList.remove('current');
        active=button;
        active.classList.add('current');
        readout.replaceChildren(node('span','',label),node('b','',amount),node('span','',source[p.source]||''));
      }
      button.onpointerenter=button.onfocus=select;
      if (y!=null) {
        path+=(previous?' L':' M')+x+' '+y;
        button.style.setProperty('--y',y/170*100+'%');
        button.append(node('i'));
        select();
      }
      previous=y!=null;
      plot.append(button);
    }
    line.setAttribute('d',path);
    svg.append(line);plot.prepend(svg);
    box.append(extremes,plot,readout);
    return box;
  }
  return {day,key,price,parseBudget,summarize,week,compare,example,client,ttl,changes,chart};
})();
if (typeof module!=='undefined') module.exports=Market;
