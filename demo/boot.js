'use strict';

// A private installation may have a separate dataset and media configuration.
// The public build replaces this loader with fixed, sample-only script tags.
(async () => {
  const load = src => new Promise((resolve,reject) => {
    const script=document.createElement('script');
    script.src=src;
    script.onload=resolve;
    script.onerror=reject;
    document.body.append(script);
  });
  const local=location.protocol==='file:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  if (local && !new URLSearchParams(location.search).has('sample')) {
    try {
      await load('media.local.js');
      if (window.rosterFiles?.length && typeof DecompressionStream==='function') {
        try {
          await load('catalog.local.js');
          window.squadData=await loadCatalog(window.rosterFiles);
        } catch {
          // The original file remains usable when a cache is missing or being updated.
        }
      }
      if (!window.squadData?.cards?.length) await load('players.local.js');
      if (!window.squadData?.cards?.length) throw new Error('Empty local dataset');
      const css=document.createElement('link');
      css.rel='stylesheet';
      css.href='media.local.css';
      document.head.append(css);
      await load('bridge.local.js').catch(()=>{});
    } catch {
      await load('sample.js');
    }
  } else {
    await load('sample.js');
  }
  await load('app.js');
  await load('search.js');
})().catch(()=>{
  document.getElementById('side').textContent='앱 파일을 불러오지 못했습니다. 압축을 풀고 index.html을 다시 열어 주세요.';
});
