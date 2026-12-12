/* PR Compass — public, read-only GitHub data. No account or API key needed. */
'use strict';
const Compass = (() => {
  function parse(s) {
    const m = String(s).trim().match(/^(?:https:\/\/github\.com\/)?([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9._-]{1,100})(?:\/pull\/|#)([1-9][0-9]{0,8})\/?$/i);
    if (!m || ['.', '..'].includes(m[2])) throw Error('badURL');
    const repo = m[1]+'/'+m[2], n=+m[3];
    return {repo,n,url:'https://github.com/'+repo+'/pull/'+n};
  }
  function proof(r) {
    // An open PR may have a test merge SHA. Never present it as a merged contribution.
    if (r.status!=='merged' || !r.mergedAt || !Number.isFinite(Date.parse(r.mergedAt)) ||
        !/^[a-f0-9]{40}$/i.test(r.mergeSha||'') || !/^[a-z0-9-]+(?:\[bot\])?$/i.test(r.author||'')) return null;
    let p;
    try { p=parse(r.url); } catch { return null; }
    if (p.repo!==r.repo || p.n!==r.n) return null;
    return {url:p.url, author:r.author, time:r.mergedAt, sha:r.mergeSha, title:r.title,
      commit:'https://github.com/'+p.repo+'/commit/'+r.mergeSha};
  }
  function delta(a,b) {
    if(!a || a.url.toLowerCase()!==b.url.toLowerCase())return [];
    const out=[];
    const change=(k,before,after)=>{if(before!==after)out.push({k,before,after});};
    change('sha',a.sha.slice(0,9),b.sha.slice(0,9));
    change('comments',a.comments,b.comments);
    if(!b.missing.length&&!a.missing.length || ['merged','closed'].includes(b.status))
      change('status',a.status,b.status);
    if(![...a.missing,...b.missing].includes('reviews')){
      for(const key of ['asked','approved','recent','older']) change(key,a[key],b[key]);
    }
    if(!a.missing.length&&!b.missing.length) {
      change('passed',a.passed,b.passed);
      change('held',a.approvals.length,b.approvals.length);
      const signature=r=>JSON.stringify([...r.items.map(i=>[i.source,i.name,i.state]),
        ...r.approvals.map(i=>['pending',i])].sort());
      if(signature(a)!==signature(b) && a.passed===b.passed && a.approvals.length===b.approvals.length)
        out.push({k:'checks'});
    }
    change('pendingReview',a.pendingReview,b.pendingReview);
    return out;
  }
  const hard = ['failure','error','timed_out','startup_failure'];
  const soft = ['cancelled','stale','skipped','neutral'];
  function normalize(id, pr, data, taken = new Date().toISOString()) {
    const {repo,n,url}=parse(id);
    if (pr.number!==n || pr.base?.repo?.full_name?.toLowerCase()!==repo.toLowerCase() ||
        pr.base?.repo?.private!==false || !/^[a-f0-9]{40}$/i.test(pr.head?.sha)) throw Error('mismatch');
    const sha=pr.head.sha, missing=[], items=[], approvals=[], reviewers=new Map();
    const partial = k => {if (!missing.includes(k)) missing.push(k);};
    const list=(key,prop)=>{
      const raw=data[key], list=prop?raw?.[prop]:raw;
      if (!Array.isArray(list)) {partial(key); return [];}
      if (list.length===100 || raw.total_count>list.length || (raw.sha && raw.sha!==sha)) partial(key);
      if (raw.sha && raw.sha!==sha) return [];
      return list;
    };
    function signal(name,state,source) {
      const label=String(name||source).slice(0,120);
      if (state==='action_required') { if(!approvals.includes(label)) approvals.push(label);return;}
      const code=state==='success'?'pass':hard.includes(state)?'fail':soft.includes(state)?'other':'pending';
      items.push({name:label,code,source,state:String(state||'pending')});
    }
    for (const c of list('check','check_runs')) {
      if(c.head_sha!==sha){partial('check');continue;}
      signal(c.name,c.conclusion||c.status,'check');
    }
    for (const s of list('status','statuses')) signal(s.context,s.state,'status');
    // A run may also have separate jobs. Never count a successful workflow a second time.
    const latest=new Map();
    for (const w of list('workflows','workflow_runs')) {
      if(w.head_sha!==sha || !['pull_request','pull_request_target'].includes(w.event)) continue;
      if (w.pull_requests?.length && !w.pull_requests.some(p=>p.number===n)) continue;
      const key=String(w.workflow_id||w.name)+':'+w.event;
      const prev=latest.get(key);
      if(!prev || Number(w.id)>Number(prev.id)) latest.set(key,w);
    }
    for(const w of latest.values()) {
      const state=w.conclusion||w.status;
      if (state!=='success') signal(w.name,state,'workflow');
    }
    const reviews=list('reviews').slice().sort((a,b)=>String(a.submitted_at).localeCompare(String(b.submitted_at))||a.id-b.id);
    for (const r of reviews){
      if (r.user?.login && ['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(r.state)) reviewers.set(r.user.login,r);
    }
    const votes=Array.from(reviewers.values());
    const changes=votes.filter(v=>v.state==='CHANGES_REQUESTED');
    const recent = reviews.filter(r=>r.state==='COMMENTED' && r.commit_id===sha && r.body?.trim()).length;
    const asked=changes.filter(v=>v.commit_id===sha).length;
    const older=changes.length-asked;
    const approved=votes.filter(v=>v.state==='APPROVED' && v.commit_id===sha).length;
    const pendingReview=(pr.requested_reviewers||[]).length+(pr.requested_teams||[]).length;
    const conflict=pr.mergeable===false || pr.mergeable_state==='dirty';
    const fail=items.some(x=>x.code==='fail');
    const waiting=items.some(x=>x.code==='pending');
    const passed=items.filter(x=>x.code==='pass').length;
    const ignored=items.some(x=>x.code==='other');
    const status=pr.merged?'merged':pr.state==='closed'?'closed':conflict?'conflict':
      asked?'changes':fail?'failure':older?'older':pr.draft?'draft':recent?'comment':
      missing.length?'partial':approvals.length?'permission':waiting?'running':
      ignored?'verify':pendingReview?'review':passed?'reported':'empty';
    return {repo,n,url,sha,taken,status,author:pr.user?.login||null,openedAt:pr.created_at||null,
      mergedAt:pr.merged?(pr.merged_at||null):null,mergeSha:pr.merged?(pr.merge_commit_sha||null):null,
      branch:pr.base.ref||null,title:String(pr.title).slice(0,270),items,approvals,
      asked,older,approved,pendingReview,recent,missing,passed,conflict,
      files:pr.changed_files,plus:pr.additions,minus:pr.deletions,
      comments:(pr.comments||0)+(pr.review_comments||0)};
  }
  const endpoint='https://api.github.com/repos/';
  async function request(path,fetcher) {
    const c=new AbortController(), h=setTimeout(()=>c.abort(),28000);
    try {
      const r=await fetcher(endpoint+path,{signal:c.signal,method:'GET',credentials:'omit',
        headers:{Accept:'application/vnd.github+json'},referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'});
      if (r.status===429 || (r.status===403 && r.headers?.get('x-ratelimit-remaining')==='0')) {
        const err=Error('limit');
        err.reset=Number(r.headers?.get('x-ratelimit-reset'))*1000||0;
        throw err;
      }
      if(!r.ok) throw Error(r.status===404?'notFound':'network');
      return await r.json();
    } finally { clearTimeout(h); }
  }
  async function load(id, fetcher=fetch) {
    const {repo,n}=parse(id), base=repo+'/', p=base+'pulls/'+n;
    const pr=await request(p,fetcher), sha=pr.head?.sha;
    if (!/^[a-f0-9]{40}$/i.test(sha)) throw Error('mismatch');
    const parts={check:'commits/'+sha+'/check-runs?per_page=100',status:'commits/'+sha+'/status?per_page=100',
      workflows:'actions/runs?head_sha='+sha+'&per_page=100',reviews:'pulls/'+n+'/reviews?per_page=100'};
    const data={};
    let limited=false,reset=0;
    await Promise.all(Object.entries(parts).map(async ([k,path])=>{
      try{data[k]=await request(base+path,fetcher);}catch(e){data[k]=null;if(e.message==='limit'){limited=true;reset=e.reset;}}
    }));
    const row=normalize(id,pr,data);
    if(limited){row.limited=true;row.reset=reset;}
    return row;
  }
  // Multinomial naive Bayes on local Arabic and English example questions.
  // This model only selects a view. GitHub evidence alone determines the status.
  const corpus={
    todo:['أخطاء تواجهني', 'يباله تعديل', 'شو علي أسوي الحين', 'شو باقي علي', 'شو يحتاج شغل مني', 'وين الفشل', 'شو يحتاج تدخل', 'شو أسوي','أي طلب لازم أعدله','وين المشاكل اللي محتاجة تدخلي','شو يباله تصليح','شو أراجع اليوم','أبغي أشوف المطلوب مني','شو يبالي أعدل','شو فشل عندي','في تعارض أو خطأ','ملاحظات لازم أرد عليها','what needs my attention','show failed checks','which changes do I need to fix','action needed','what failed','show conflicts and failures','which ones need my action','fix review comments'],
    hold:['المعلق ينتظرهم','معلقة عندهم','وين لازم موافقتهم','شو ينتظر موافقة الفريق','منو لازم يوافق','وين ناطرين الإذن','شو واقف عندهم','الموافقات المعلقة لتشغيل الفحوصات','وين ننتظر المراجعين','أي طلب ينتظر المشرف','شو معلق عند الفريق','waiting for permission','needs approval from maintainers','blocked on a maintainer','pending workflow approval','who must approve checks','waiting for the team'],
    pass:['الفحوصات نجحت','شو نجح','الفحوصات اللي مشت كلها','الفحوصات الناجحة','عطني اللي اجتاز الاختبارات','اللي باللون الأخضر','طلبات ناجحة','checks passed','all checks green','passed tests','show successful checks','which tests succeeded','only passing checks'],
    merged:['شو اندمج','وين المساهمات المدموجة','أي طلب دمجوه','اللي اندمجت','شو تم دمجه','المساهمات اللي انقبلت واندمجت','what got merged','merged pull requests','already merged','show merged work','what landed'],
    changed:['شو تغير من أمس','في شي يديد','شو استوى من آخر مرة','أبغي المستجدات','آخر التغييرات','what changed recently','show updates','any new activity','since last refresh'],
    all:['كل الطلبات','عرض جميع المشاريع','راوني كل شي','كل المساهمات','عرض الكل','كل المشاريع','رجعني للكل','show all','all contributions','all pull requests','everything','reset filters']
  };
  function words(t) {
    return (t.toLowerCase().normalize('NFKC').replace(/[أإآ]/g,'ا').replace(/[ً-ٟـ]/g,'')
      .match(/[a-z]+|[\u0621-\u064a]+/g)||[]).filter(w=>!['في','من','أي','اي','شو','اللي','هل','عندي','ممكن','وين','راوني','وريني','ورايني','عرض','أبغي','ابغي','ا','علي','me','the','is','for','any','what','of','do','are','show','i','my','which','on','to','that','a','ones','please','requests','pull','الفحوصات','checks','طلب','الطلبات','شي','tests'].includes(w));
  }
  const counts={},totals={},vocab=new Set();
  for(const [key,examples] of Object.entries(corpus)){
    counts[key]=new Map();totals[key]=0;
    for (const w of words(examples.join(' '))){
      vocab.add(w);totals[key]++; counts[key].set(w,(counts[key].get(w)||0)+1);
    }
  }
  function intent(t){
    if (/(?:^|\s)(?:not|no|except|without|don't|ما|مو|مب|غير|بدون|لا|الا|إلا)(?:\s|$)/i.test(t)) return null;
    const x=words(t).filter(w=>vocab.has(w));
    if(!x.length)return null;
    const scored=Object.keys(counts).map(k=>[k,x.reduce((v,w)=>v+Math.log(((counts[k].get(w)||0)+0.5)/(totals[k]+0.5*vocab.size)),0)]).sort((a,b)=>b[1]-a[1]);
    return scored[0][1]-scored[1][1]>0.72?scored[0][0]:null;
  }
  function matches(row,view) {
    const done=['merged','closed'].includes(row.status);
    if(view==='all')return true;
    if(view==='changed')return !!row.changes?.length;
    if(view==='merged')return row.status==='merged';
    if(done)return false;
    if(view==='todo')return ['changes','conflict','failure','older','comment','draft'].includes(row.status);
    if(view==='hold')return !!row.approvals.length;
    if(view==='pass')return !row.missing.length&&!row.approvals.length&&row.items.length>0&&row.items.every(x=>x.code==='pass');
    return false;
  }
  return {parse,normalize,load,intent,matches,delta,proof};
})();
if(typeof module!=='undefined') module.exports=Compass;
