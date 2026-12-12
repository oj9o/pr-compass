'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parse,normalize,load,intent,matches}=require('./core');
const sha='a'.repeat(40),other='b'.repeat(40),id='demo/project#5';
const pr={base:{repo:{full_name:'demo/project',private:false}},number:5,title:'Test',
  state:'open',head:{sha},requested_reviewers:[],changed_files:1,additions:1,deletions:0};
const feeds={check:{check_runs:[]},status:{sha,statuses:[]},workflows:{workflow_runs:[]},reviews:[]};
const row=(d={},p={})=>normalize(id,{...pr,...p},{...feeds,...d});
const check=conclusion=>({check:{check_runs:[{head_sha:sha,name:'docs',conclusion}]}});
const wf=(conclusion,opts={})=>({id:23,workflow_id:1,head_sha:sha,event:'pull_request',name:'CI',conclusion,...opts});
const actions=(...workflow_runs)=>({workflows:{workflow_runs}});
const review=(state,commit_id=sha,id=1)=>({state,commit_id,user:{login:'reviewer'},id});
test('accepts canonical GitHub URLs and owner/repo#n',()=>assert.deepEqual(parse('https://github.com/demo/project/pull/5/'),parse(id)));
test('rejects non-GitHub origins, credentials, path traversal and query injection',()=>{
 for(const v of ['https://github.com.evil/abc/d/pull/1','http://github.com/a/b/pull/1','a/..#5','foo/bar#0','https://x@github.com/a/b/pull/1','a/b#123?token=a','a/b/../pull/4','a/b#1\nc/d#3'])assert.throws(()=>parse(v));
});
test('rejects private repositories and mismatched references',()=>{
 assert.throws(()=>row({},{base:{repo:{full_name:'demo/project',private:true}}}));
 assert.throws(()=>row({},{number:9}));assert.throws(()=>row({},{head:{sha:'oops'}}));
});
test('no checks never becomes a pass',()=>assert.equal(row().status,'empty'));
test('stale status is never counted',()=>assert.equal(row({status:{sha:other,statuses:[{state:'success'}]}}).status,'partial'));
test('stale jobs are excluded',()=>assert.equal(row({check:{check_runs:[{head_sha:other,conclusion:'failure'}]}}).status,'partial'));
test('permission request is not a failing check',()=>{
 const r=row({...check('success'),...actions(wf('action_required'))});
 assert.equal(r.status,'permission');assert.equal(r.passed,1);assert.equal(matches(r,'pass'),false);assert.equal(matches(r,'todo'),false);
});
test('ignores another PR, another SHA and unrelated workflow events',()=>assert.equal(row(actions(wf('failure',{pull_requests:[{number:9}]}),wf('failure',{event:'push'}),wf('failure',{head_sha:other}))).status,'empty'));
test('latest run supersedes older run of same workflow',()=>assert.equal(row(actions(wf('failure'),wf('success',{id:24}))).status,'empty'));
test('a failed job takes priority over permission',()=>assert.equal(row({...check('failure'),...actions(wf('action_required'))}).status,'failure'));
test('a passed job alone does not mean merged',()=>assert.equal(row(check('success')).status,'reported'));
test('cancelled skipped and stale jobs are not successes',()=>{for(const s of ['cancelled','skipped','stale','neutral'])assert.equal(row(check(s)).status,'verify');});
test('unfinished check',()=>assert.equal(row(check(null)).status,'running'));
test('latest formal review wins even if records arrive out of order',()=>assert.equal(row({reviews:[review('APPROVED',sha,2),review('CHANGES_REQUESTED')]}).asked,0));
test('a comment does not cancel a change request',()=>assert.equal(row({reviews:[review('CHANGES_REQUESTED'),review('COMMENTED',sha,2)]}).status,'changes'));
test('older requests are identified separately',()=>assert.equal(row({reviews:[review('CHANGES_REQUESTED',other)]}).status,'older'));
test('dismissed reviews are not active',()=>assert.equal(row({reviews:[review('CHANGES_REQUESTED'),review('DISMISSED',sha,2)]}).status,'empty'));
test('truncated feeds and unavailable sources are marked',()=>{
 assert.equal(row({...check('success'),reviews:null}).status,'partial');
 assert.equal(row({reviews:Array(100).fill(review('COMMENTED'))}).status,'partial');
 assert.equal(row({check:{total_count:2,check_runs:[]}}).status,'partial');
});
test('merged, closed, draft and conflict are distinct',()=>{
 assert.equal(row(check('failure'),{merged:true,state:'closed'}).status,'merged');
 assert.equal(row({},{state:'closed'}).status,'closed');assert.equal(row({},{draft:true}).status,'draft');assert.equal(row({},{mergeable:false}).status,'conflict');
});
test('checks use GET, no credentials, and exact head',async()=>{
 let calls=0;
 const r=await load(id,async(url,opt)=>{
   calls++;assert.equal(opt.method,'GET');assert.equal(opt.credentials,'omit');
   assert.equal(new URL(url).hostname,'api.github.com');
   if(!url.includes('pulls/'))assert.ok(url.includes(sha));
   const v=url.includes('/reviews')?[]:url.includes('/actions/')?feeds.workflows:url.includes('check-runs')?check('success').check:url.includes('/status')?feeds.status:pr;
   return {ok:true,json:async()=>v};
 });
 assert.equal(calls,5);assert.equal(r.status,'reported');
});
test('rate limit is explicit',async()=>assert.rejects(load(id,async()=>({status:429})),/limit/));
test('network failure after PR read cannot masquerade as success',async()=>assert.equal((await load(id,async url=>{if(url.endsWith('/pulls/5'))return {ok:true,json:async()=>pr};throw Error('offline');})).status,'partial'));
test('UAE Arabic and English intent smoke tests',()=>{
 const cases={todo:['في تعديل مطلوب مني','شو باقي عليّ؟','what failed today'],hold:['وين ننتظر موافقتهم؟','شو واقف عندهم؟','waiting for approval'],pass:['طلباتي الناجحة','وين الفحوصات اللي نجحت؟','what passed'],merged:['ورايني اللي اندمجت','شو دمجوه؟','merged contributions'],all:['كل شي','رجعني للكل','everything please']};
 for(const [k,ss] of Object.entries(cases)) for(const s of ss)assert.equal(intent(s),k,s);
});
test('unknown or negated questions trigger no guess',()=>{for(const x of ['شو الجو','مب المدموجة','not merged','weather',''])assert.equal(intent(x),null);});
test('seed is minimal, public and contains no discussion bodies',()=>{
 const data=require('./snapshot.json');for(const r of data){assert.equal(parse(r.url).n,r.n);assert.ok(!Object.hasOwn(r,'body'));assert.equal(r.sha.length,40);}
});


test('a limit on one feed is surfaced even on a merged item',async()=>{
 const r=await load(id,async u=>u.endsWith('/pulls/5')?{ok:true,json:async()=>({...pr,merged:true})}:{status:429});
 assert.equal(r.status,'merged');assert.equal(r.limited,true);assert.ok(r.missing.includes('reviews'));
});
const {proof,delta}=require('./core');
const seeds=require('./snapshot.json');
const merged=seeds.find(r=>r.status==='merged');
test('only a merged request has a public contribution card',()=>{
 assert.equal(seeds.filter(proof).length,1);
 assert.equal(proof(merged).author,'oj9o');
 for(const status of ['closed','reported','permission','draft'])assert.equal(proof({...merged,status}),null);
});
test('reject missing provenance, invalid links and malformed commits',()=>{
 for(const fields of [{author:null},{mergedAt:null},{mergeSha:'bad'},{url:'https://example.com/a/b/pull/1'},{n:9}])
 assert.equal(proof({...merged,...fields}),null);
});
test('ignore the speculative SHA that GitHub supplies on an open request',()=>{
 assert.equal(row({},{merge_commit_sha:other}).mergeSha,null);
});
test('do not leak review text or author email',()=>{
 const r=row({reviews:[{...review('COMMENTED'),body:'PRIVATE_TEXT'}]},{user:{login:'alice',email:'EMAIL_DATA'}});
 assert.equal(r.author,'alice');assert.doesNotMatch(JSON.stringify(r),/PRIVATE_TEXT|EMAIL_DATA/);
});
test('compare only the same contribution',()=>{
 assert.deepEqual(delta(seeds[0],seeds[1]),[]);assert.deepEqual(delta(row(),row()),[]);
});
test('compare revision, status and checks independently',()=>{
 const a=row(check('success')),b=row(check('failure'));
 assert.deepEqual(delta(a,b).map(d=>d.k),['status','passed']);
 assert.equal(delta(a,{...a,sha:other})[0].k,'sha');
});
test('do not mistake lost data for a resolved check',()=>{
 assert.deepEqual(delta(row(actions(wf('action_required'))),row({workflows:null})),[]);
});
test('a switched check with an identical count is still news',()=>{
 const a=row(check('success')),b=row(check('success'));b.items[0].name='CI';
 assert.equal(delta(a,b)[0].k,'checks');
});
test('UAE update questions and English equivalents',()=>{
 for(const q of ['شو تغيّر؟','في شي يديد؟','what changed?','any new activity?'])assert.equal(intent(q),'changed');
});
test('summary counts workflows independently from requests',()=>{
 assert.equal(seeds.filter(r=>matches(r,'hold')).length,3);assert.equal(seeds.flatMap(r=>r.approvals).length,6);
 assert.equal(seeds.filter(r=>matches(r,'merged')).length,1);assert.equal(seeds.filter(r=>matches(r,'todo')).length,0);
});
test('report the actual reset time',async()=>{
 await assert.rejects(load(id,async()=>({status:403,headers:{get:k=>k.endsWith('remaining')?'0':'1797082059'}})),e=>e.message==='limit'&&e.reset===1797082059000);
});
