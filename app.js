'use strict';
const $=id=>document.getElementById(id);
let ar=true, view='all', rows=snapshot.slice(), busy=false, progress='', note='', selected=false;
const current=new Set(), failed=new Set();
const t=(a,e)=>ar?a:e;
function el(tag,text,cls,dir){
  const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;if(dir)e.dir=dir;return e;
}
function link(label,url,cls) {
  const a=el('a',label,cls);a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a;
}
const fmt=s=>new Date(s).toLocaleString(ar?'ar-AE-u-nu-latn':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dubai'});
const names=()=>({
  all:t('الكل','All'),todo:t('تحتاج تدخّلي','My action'),hold:t('بانتظار الإذن','Needs permission'),
  pass:t('الفحوصات ناجحة','Checks passed'),merged:t('مدمجة','Merged'),changed:t('المستجدات','Changes')
});
const statuses=()=>({
  permission:[t('بانتظار الإذن','Needs permission'),t('تشغيل الفحوصات يحتاج موافقة الفريق.','The workflows need a maintainer’s approval to run.'),'hold'],
  reported:[t('الفحوصات ناجحة','Reported checks passed'),t('ما ظهر فشل في النتائج المتاحة. قرار الدمج عند الفريق.','The reported checks passed. The project still decides on merging.'),'good'],
  merged:[t('تم الدمج','Merged'),t('اندمجت المساهمة في المشروع.','This contribution has been merged.'),'merged'],
  closed:[t('مغلق','Closed'),t('أُغلق الطلب من دون دمج. راجع النقاش لمعرفة السبب.','Closed without merging. See the discussion for the reason.'),''],
  changes:[t('مطلوب تعديل','Changes requested'),t('راجع طلبات التعديل على نفس النسخة.','Review the requested changes on this revision.'),'bad'],
  failure:[t('فحص فشل','Check failed'),t('راجع سجل الفحص وقارنه بالنسخة الأصلية قبل تحديد السبب.','Review the logs and compare against the base before assigning a cause.'),'bad'],
  conflict:[t('تعارض','Conflict'),t('راجع التغييرات المتعارضة مع الفرع الأساسي.','Resolve the conflict with the base branch.'),'bad'],
  older:[t('مراجعة سابقة','Earlier review'),t('قارن الملاحظات السابقة بآخر تعديل قبل إعادة العمل.','Compare the earlier requests with the latest changes.'),'hold'],
  comment:[t('ملاحظة للمراجعة','Review note'),t('راجع الملاحظة على آخر نسخة. قد لا تحتاج تعديلًا.','Read the review note on the latest version. A change may be unnecessary.'),'hold'],
  draft:[t('مسودة','Draft'),t('راجع المسودة قبل تحويلها إلى طلب جاهز.','Check the draft before requesting review.'),''],
  partial:[t('بيانات ناقصة','Partial data'),t('بعض البيانات غير متاحة أو تجاوزت صفحة واحدة. راجع GitHub.','Some results are unavailable or exceed one page. Check GitHub.'),'hold'],
  review:[t('بانتظار المراجعة','Awaiting review'),t('الفريق استلم طلب مراجعة.','A reviewer has been requested.'),''],
  running:[t('قيد الانتظار','Pending'),t('في فحوصات ما ظهرت نتيجتها بعد.','Some checks have not reported a result yet.'),''],
  verify:[t('تحقق من الفحوصات','Check details'),t('في نتائج ملغاة أو محايدة أو متخطاة.','A check was cancelled, neutral, stale or skipped.'),''],
  empty:[t('ما ظهرت نتائج','No results yet'),t('ما وصل فحص لآخر نسخة حتى الآن.','No check result is available for this revision.'),'']
});
const opened=new Set(), compared=new Set();
const counts=k=>rows.filter(x=>Compass.matches(x,k)).length;
const inFlight=()=>rows.filter(x=>!['closed','merged'].includes(x.status));
const safeStatus=r=>['permission','reported','merged'].includes(r.status)?r.status:Compass.matches(r,'todo')?'bad':'other';
const personal=r=>r.author==='oj9o'?'Mouza AlDarmaki · @oj9o':'@'+r.author;
const appSymbols={add:'M12 5v14M5 12h14',reload:'M20 5v6h-6M20 11a8 8 0 1 0-2.1 6.5',go:'m6 9 6 6 6-6',close:'m6 6 12 12M6 18 18 6',search:'M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',save:'M12 2v14m-5-5 5 5 5-5M4 16v5h16v-5'};
function svg(tag,attrs){
 const a=document.createElementNS('http://www.w3.org/2000/svg',tag);
 Object.entries(attrs).forEach(([k,v])=>a.setAttribute(k,v));return a;
}
function icon(k){
 const a=svg('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','stroke-width':1.8,'aria-hidden':true});
 a.append(svg('path',{d:appSymbols[k]}));return a;
}
function btn(name,cls,click){const b=el('button',name,cls);b.type='button';b.onclick=click;return b;}
function compass(){
 const s=$('rose');s.replaceChildren();
 const ring=(r,opacity)=>s.append(svg('circle',{cx:240,cy:124,r,stroke:'#8ed4ca',fill:'none',opacity}));
 for(let i=0;i<=8;i++)ring(39+22*i,i<4?.23:.1);
 for(let i=0;i<72;i++){
   const a=i*Math.PI/36, x=Math.sin(a),y=Math.cos(a),len=i%3?5:10;
   s.append(svg('line',{x1:240+x*101,y1:124+y*101,x2:240+x*(101+len),y2:124+y*(101+len),stroke:'#b9f6df',opacity:i%3?.26:.59}));
 }
 for(const [x,y,l] of [[240,12,'N'],[240,244,'S'],[120,128,'W'],[360,128,'E']]){
   const tag=svg('text',{x,y,fill:'#a3d9dc','font-size':11,'text-anchor':'middle'});tag.textContent=l;s.append(tag);
 }
 const arr=svg('g',{transform:'translate(240 124) rotate(32)'});
 for (const [d,c] of [['M0 -73 14 0 0 -8Z','#79efd1'],['M0 -73 -14 0 0 -8Z','#38a79f'],['M0 73 -14 0 0 8Z','#93bdca'],['M0 73 14 0 0 8Z','#e3f7fa']])
  arr.append(svg('path',{d,fill:c}));
 arr.append(svg('circle',{r:9,fill:'#143c48',stroke:'#75e1cf','stroke-width':2}),svg('circle',{r:3,fill:'#fff'}));s.append(arr);
}
function pins(){
 $('pins').replaceChildren();
 const coords=[[21,24],[82,25],[11,56],[82,72],[28,86]];
 const colors={permission:'#ffcf7b',reported:'#75f2d5',merged:'#c6a6ff',bad:'#ff9180',other:'#def5ff'};
 rows.slice(0,5).forEach((r,i)=>{
  const firm=r.repo.split('/')[0],short=firm.length>12?firm.slice(0,10)+'…':firm;
  const p=btn(short+' #'+r.n,'pin',()=>{
    view='all';selected=false;$('query').value='';opened.add(r.url);render();
    $('row'+i).scrollIntoView({block:'center',behavior:'instant'});$('toggle'+i).focus({preventScroll:true});
  });
  p.style.left=coords[i][0]+'%';p.style.top=coords[i][1]+'%';p.style.setProperty('--pin',colors[safeStatus(r)]);
  p.setAttribute('aria-label',r.repo+' #'+r.n+' · '+statuses()[r.status][0]);$('pins').append(p);
 });
}
function showProof(r){
 const proof=Compass.proof(r);if(!proof)return;
 const canvas=$('certificate'),g=canvas.getContext('2d');g.save();g.direction='ltr';g.textAlign='left';
 const grad=g.createLinearGradient(0,0,1600,900);grad.addColorStop(0,'#0a1e32');grad.addColorStop(1,'#13484c');g.fillStyle=grad;g.fillRect(0,0,1600,900);
 for(let i=0;i<15;i++){g.beginPath();g.arc(1395,275,84+i*35,0,Math.PI*2);g.strokeStyle='rgba(117,234,207,0.12)';g.lineWidth=1.6;g.stroke();}
 g.save();g.translate(1370,218);g.rotate(.54);
 for(const [sign,col] of [[1,'#6df3d0'],[-1,'#dff9ff']]){
  g.beginPath();g.moveTo(0,-sign*135);g.lineTo(-25,0);g.lineTo(0,-sign*19);g.lineTo(25,0);g.closePath();g.fillStyle=col;g.fill();
 }
 g.restore();
 function write(s,x,y,size,color,weight=550,max=1400){
   g.font=weight+' '+size+'px -apple-system,Arial,sans-serif';g.fillStyle=color;
   let out=String(s).replace(/[\u202a-\u202e\u2066-\u2069]/g,'');
   while(out.length>1&&g.measureText(out).width>max)out=out.slice(0,-1);
   g.fillText(out.length<s.length?out+'…':out,x,y,max);
 }
 write('PR COMPASS     /     OPEN SOURCE',90,104,27,'#8fe5cf');
 write('MERGED    ·    '+new Date(proof.time).toISOString().slice(0,10)+' UTC',90,201,30,'#83efd3');
 write(r.repo+'  #'+r.n,90,315,50,'#f7ffff',630,1090);
 const words=proof.title.split(/\s+/);let first='';g.font='600 63px -apple-system,Arial,sans-serif';
 while(words.length&&g.measureText(first+' '+words[0]).width<1340)first+=(first?' ':'')+words.shift();
 write(first||words.shift(),90,431,63,'#fff',600,1380);if(words.length)write(words.join(' '),90,507,63,'#fff',600,1380);
 write(personal(r),90,631,43,'#d8f7f3',550);
 g.fillStyle='#416673';g.fillRect(90,694,1420,2);
 write(proof.url.replace('https://',''),90,766,32,'#ffffff');
 write('Merge commit   '+proof.sha.slice(0,12)+'    ·    '+r.files+' files changed',90,819,26,'#aacdd4');
 g.restore();
 canvas.setAttribute('aria-label',proof.title+' · '+personal(r)+' · '+proof.url);
 const save=btn(t('حفظ الصورة','Save PNG'),'primary',()=>{
  const a=el('a');a.download=r.repo.replace('/','-')+'-'+r.n+'.png';a.href=canvas.toDataURL('image/png');a.click();
 });
 save.prepend(icon('save'));
 $('links').replaceChildren(save,link(t('طلب الدمج ↗','Pull request ↗'),proof.url),link(t('سجل الدمج ↗','Merge commit ↗'),proof.commit));
 $('proof').showModal();
}
function card(r,i){
 const status=statuses()[r.status],on=opened.has(r.url), box=el('article',null,'entry'+(on?' open':''));box.id='row'+i;
 const grid=el('div',null,'grid'),id=el('div',null,'ident flex'), project=el('div',null,'project'),org=r.repo.split('/')[0];
 const badge=el('span',org.slice(0,2).toUpperCase(),'badge','ltr');
 const hues={NVIDIA:['#e8f6da','#45740e'],microsoft:['#e0efff','#1765a7'],IBM:['#e3ecfe','#2355aa'],canonical:['#ffebe0','#ae4109'],'ibm-granite':['#ede8ff','#6340a1']};
 [badge.style.background,badge.style.color]=Object.hasOwn(hues,org)?hues[org]:['#dff1ee','#155d54'];
 const repo=link(r.repo+' #'+r.n+' ↗',r.url,'repo');repo.dir='ltr';
 const meta=el('div',null,'measures');
 meta.append(el('span',t('الملفات ','Files ')+r.files),el('bdi','+'+r.plus,'plus','ltr'),el('bdi','−'+r.minus,'minus','ltr'),el('bdi',r.sha.slice(0,8),'','ltr'));
 if(r.changes?.length)meta.append(el('b',t('تغيّر','Updated'),'plus'));
 function toggle(){on?opened.delete(r.url):opened.add(r.url);box.replaceWith(card(r,i));$('toggle'+i).focus({preventScroll:true});}
 const title=btn(r.title,'title',toggle);title.dir='auto';
 project.append(repo,title,meta);id.append(badge,project);
 const signals=el('div',null,'signals');
 signals.append(el('div',r.approvals.length?t('بانتظار الإذن ','On hold ')+r.approvals.length:t('فحوصات ناجحة ','Passed checks ')+r.passed),
  el('small',r.status==='merged'?t('تم الدمج ','Merged ')+r.mergedAt?.slice(0,10):t('طلبات مراجعة ','Review requests ')+r.pendingReview));
 const side=el('div',null,'side');side.append(el('div',status[0],'state '+safeStatus(r)));
 if(Compass.proof(r))side.append(btn(t('بطاقة الإنجاز ↗','Contribution card ↗'),'proofBtn',()=>showProof(r)));
 else side.append(el('small',failed.has(r.url)?t('تعذّر التحديث','Refresh failed'):r.missing.length?t('قراءة جزئية','Partial data'):current.has(r.url)?t('قراءة جديدة','Updated'):t('نسخة محفوظة','Snapshot'),failed.has(r.url)||r.missing.length?'error':''));
 const more=btn(null,'icon more',toggle);more.append(icon('go'));more.id='toggle'+i;
 more.setAttribute('aria-label',t('تفاصيل ','Details for ')+r.repo);
 for (const b of [more,title])b.setAttribute('aria-expanded',String(on));
 grid.append(id,signals,side,more);box.append(grid);if(!on)return box;
 const details=el('section',null,'details'),cols=el('div',null,'cols'),left=el('div'),right=el('div');
 const fields={sha:t('النسخة','Revision'),status:t('الحالة','Status'),passed:t('فحوصات ناجحة','Passed'),held:t('بانتظار الإذن','On hold'),approved:t('موافقات','Approved'),asked:t('تعديلات','Change requests'),pendingReview:t('طلبات مراجعة','Reviews requested'),comments:t('تعليقات','Comments'),recent:t('ملاحظات جديدة','Comments on head'),older:t('ملاحظات سابقة','Prior requests'),checks:t('تغيّرت تفاصيل الفحوصات','Check details changed')};
 if(r.changes?.length){
  const diff=el('div',null,'change');
  for(const c of r.changes){
   const val=v=>c.k==='status'?statuses()[v][0]:v;
   const d=el('div',fields[c.k]+' ');if(c.k!=='checks')d.append(el('bdi',val(c.before)+' → '+val(c.after),'','ltr'));diff.append(d);
  }details.append(diff);
 }
 left.append(el('h3',t('الخطوة التالية','Next step')),el('p',status[1]));
 const rev=el('p',t('الفرع المستهدف ','Base branch '),'facts');rev.append(el('code',r.branch||'—','','ltr'));left.append(rev);
 if(r.approved||r.asked||r.comments)left.append(el('p',t('موافقات على النسخة ','Approvals on head ')+r.approved+' · '+t('التعليقات ','Comments ')+r.comments,'facts'));
 left.append(el('small',fmt(r.taken)+t(' بتوقيت الإمارات',' GST')));
 if(r.missing.length)left.append(el('p',t('بيانات ناقصة · ','Partial data · ')+r.missing.join(', '),'error'));
 right.append(el('h3',t('الفحوصات','Checks')));
 function line(k,v){const l=el('div',null,'line');l.append(el('bdi',k,'','ltr'),el('span',v));right.append(l);}
 for(const a of r.approvals)line(a,t('يلزم إذن','Permission required'));
 for(const a of r.items)line(a.name,a.state==='success'?t('نجح','Passed'):a.state);
 if(!r.items.length&&!r.approvals.length)right.append(el('p',t('ما ظهرت نتائج','No results reported')));
 cols.append(left,right);
 const tools=el('div',null,'links flex'),update=btn(t('تحديث الطلب','Refresh PR'),'',()=>refresh([r.url]));update.disabled=busy;
 tools.append(link(t('الطلب ↗','Open PR ↗'),r.url),link(t('فرق الملفات ↗','View diff ↗'),r.url+'/files'),link(t('الفحوصات ↗','Checks ↗'),r.url+'/checks'),update);
 if(!snapshot.some(x=>x.url.toLowerCase()===r.url.toLowerCase()))tools.append(btn(t('إزالة من العرض','Remove from view'),'remove',()=>{rows=rows.filter(o=>o.url!==r.url);opened.delete(r.url);render();}));
 details.append(cols,tools);box.append(details);return box;
}
function select(v){view=v;selected=false;$('query').value='';render();}
function render(){
 document.documentElement.dir=ar?'rtl':'ltr';document.documentElement.lang=ar?'ar':'en';
 const live=inFlight(),held=live.reduce((n,r)=>n+r.approvals.length,0);
 const partial=rows.some(r=>failed.has(r.url)||r.missing.length), act=counts('todo');
 const info={
 lang:t('English','العربية'),asof:current.size?t('وقت القراءة في تفاصيل كل طلب','Read times are in each request'):t('نسخة محفوظة · 12 ديسمبر 2026','Saved snapshot · 12 Dec 2026'),
 headline:act?t('في طلبات تحتاج تدخّلج','Your review is needed'):partial?t('في بيانات تحتاج تحقق','Some results are incomplete'):held?t('الدور على فرق المشاريع','Waiting on project teams'):t('ما ظهر طلب تعديل','No change request reported'),
 insight:partial?t('راجعي وقت القراءة في كل بطاقة.','See each card for last read time.'):held?t('عدد عمليات التشغيل اللي تنتظر الإذن '+held+'، موزّعة على '+counts('hold')+' طلبات.','Workflows waiting for permission: '+held+' across '+counts('hold')+' pull requests.'):t('افتحي أي طلب لمراجعة الفحوصات وآخر نسخة.','Open a request to inspect its latest checks and revision.'),
 ask:t('عرض','Show'),how:t('كيف تقرأ البوصلة النتائج؟','How does this work?'),
 method:t('نقرأ أحدث نسخة من الطلب وفحوصاتها والمراجعات. التغييرات محسوبة من آخر قراءتين في هالجلسة. قد تتداخل التصفيات. نعرض أول 100 نتيجة من كل مصدر وننبّه عند النقص. نجاح الفحوصات ما يضمن الدمج.','We compare the latest two readings in this session, with up to 100 items per feed. Filters can overlap. Reported passes do not imply approval.'),
 privacy:t('مصنّف نصي محلي يفهم أسئلة قصيرة بالإماراتي والإنجليزي ويختار التصفية. ما نرسل أسئلتج لأي جهة. كل تحديث يقرأ بيانات عامة من GitHub بدون تسجيل دخول. الطلبات المضافة مؤقتة.','A local classifier chooses filters from short Emirati Arabic or English queries. Questions stay on your device. Updates read public GitHub data without signing in. Added requests last for this session.'),
 addTitle:t('إضافة طلب عام','Add a public pull request'),urlLabel:t('رابط GitHub','GitHub URL'),fetch:t('إضافة','Add PR'),
 public:t('نقرأ بيانات الطلب فقط. ما نسوي أي تغيير في GitHub.','Read-only. Nothing will be changed on GitHub.'),
 proofTitle:t('بطاقة المساهمة المدمجة','Merged contribution'),aboutProof:t('بطاقة شخصية من PR Compass، معها رابط الطلب وسجل الدمج.','Personal contribution record from PR Compass. The links below lead to the original PR and commit.')
 };
 for(const [k,v] of Object.entries(info))$(k).textContent=v;
 for(const b of document.querySelectorAll('.close')){b.setAttribute('aria-label',t('إغلاق','Close'));b.replaceChildren(icon('close'));}
 $('new').replaceChildren(icon('add'),el('span',t('إضافة طلب','Add PR'),'wide'));$('new').setAttribute('aria-label',t('إضافة طلب','Add PR'));
 $('refresh').replaceChildren(icon('reload'),el('span',busy?progress:t('تحديث المفتوحة','Refresh open'),busy?'':'wide'));
 $('refresh').setAttribute('aria-label',t('تحديث المفتوحة','Refresh open'));
 $('new').disabled=$('lang').disabled=$('fetch').disabled=busy;$('refresh').disabled=busy||!live.length;
 $('query').dir=$('query').value?'auto':document.documentElement.dir;
 $('query').placeholder=t('اسألي بالإماراتي أو الإنجليزي…','Ask in English or Emirati Arabic…');$('query').setAttribute('aria-label',$('query').placeholder);
 $('notice').textContent=note;
 $('numbers').replaceChildren();
 for(const [k,v,n] of [['all',rows.length,t('كل الطلبات','Requests')],['todo',act,t('تحتاج تدخّلي','My action')],['hold',counts('hold'),t('بانتظار الإذن','On hold')],['merged',counts('merged'),t('مدمجة','Merged')]]){
  const m=btn(null,'metric',()=>select(k));m.append(el('b',v),el('span',n));$('numbers').append(m);
 }
 pins();
 $('tips').replaceChildren();
 for(const q of (ar?['شو باقي عليّ؟','شو واقف عندهم؟','شو اندمج؟','شو تغيّر؟']:['What needs attention?','Waiting for approval?','What got merged?','What changed?'])){
  $('tips').append(btn(q,'',()=>{$('query').value=q;ask();}));
 }
 $('filters').replaceChildren();
 for(const [k,label] of Object.entries(names())){
   const b=btn(label,'tab',()=>{select(k);$('filters').querySelector('[aria-pressed=true]').focus({preventScroll:true});});b.append(el('b',counts(k)));b.setAttribute('aria-pressed',String(k===view));$('filters').append(b);
 }
 const shown=rows.filter(r=>Compass.matches(r,view));
 $('count').textContent=shown.length+' / '+rows.length;
 $('rows').replaceChildren(...shown.map(r=>card(r,rows.indexOf(r))));
 $('empty').hidden=!!shown.length;
 $('empty').textContent=view==='changed'?(compared.size?t('ما ظهر تغيير في الطلبات اللي تم تحديثها بنجاح.','No changes detected on successfully refreshed requests.'):t('حدّثي الطلبات للمقارنة مع آخر قراءة.','Refresh to compare with the previous reading.')):view==='todo'?t('ما ظهر إجراء مطلوب منج في البيانات المتاحة.','No action is indicated in the available data.'):t('ما في طلب مطابق.','No matches.');
 $('reply').textContent=selected===null?t('جرّبي اسم المشروع أو اختاري من التصفيات.','Try a filter or a project name.'):selected?t('التصفية · ','Filter · ')+(names()[view]||view):'';
}

function ask(){
 const q=$('query').value.trim().toLowerCase();
 const k=Compass.intent(q);
 const byName=q&&rows.filter(r=>r.repo.toLowerCase().includes(q)||'#'+r.n===q);
 if(!k&&byName.length){
  select('all');const i=rows.indexOf(byName[0]);opened.add(rows[i].url);render();$('row'+i).scrollIntoView({block:'center'});return;
 }
 view=k||'all';selected=k?true:null;render();
 if(k==='merged'&&counts('merged')===1){const r=rows.find(x=>x.status==='merged');if(Compass.proof(r))showProof(r);}
}
let resetUntil=0;
async function refresh(ids){
 if(busy)return;busy=true;selected=false;note='';$('query').value='';
 try{
 for(let i=0;i<ids.length;i++){
  progress=(i+1)+' / '+ids.length;render();const id=ids[i];
  try{
    if(Date.now()<resetUntil)throw Object.assign(Error('limit'),{reset:resetUntil});
    const r=await Compass.load(id);
    const index=rows.findIndex(x=>x.url.toLowerCase()===r.url.toLowerCase());
    if(index<0)rows.unshift(r);
    else{
      const before=rows[index];r.changes=Compass.delta(before,r);
      if(!before.missing.length&&!r.missing.length)compared.add(r.url);
      rows[index]=r;current.delete(before.url);failed.delete(before.url);
    }
    current.add(id);failed.delete(id);
    if(r.limited)throw Object.assign(Error('limit'),{reset:r.reset});
  }catch(e){
    failed.add(id);
    if(e.message==='limit'){
      resetUntil=e.reset||0;
      note=t('وصلنا حد طلبات GitHub. المحاولة التالية ','GitHub request limit reached. Try again ')+(resetUntil?fmt(resetUntil)+' GST':t('لاحقًا.','later.'));
      break;
    }
    note=e.message==='notFound'?t('الطلب غير موجود أو غير عام.','PR not found or not public.'):t('تعذّر التحديث. آخر قراءة موضّحة في التفاصيل.','Update failed. See the last read time in details.');
  }
 }
 }finally{busy=false;render();}
}
$('new').onclick=()=>{$('addError').textContent='';$('create').showModal();$('url').focus();};
$('refresh').onclick=()=>refresh(inFlight().map(r=>r.url));
$('lang').onclick=()=>{ar=!ar;note='';render();};
$('query').oninput=()=>{$('query').dir=$('query').value?'auto':document.documentElement.dir;};
$('question').onsubmit=e=>{e.preventDefault();ask();};
$('add').onsubmit=e=>{e.preventDefault();let ref;
 try{ref=Compass.parse($('url').value);}catch{$('addError').textContent=t('استخدمي رابط طلب عام مثل github.com/owner/repo/pull/123','Enter a public URL like https://github.com/owner/repo/pull/123');return;}
 $('create').close();$('url').value='';view='all';refresh([ref.url]);};
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
$('searchIcon').append(icon('search'));compass();render();
