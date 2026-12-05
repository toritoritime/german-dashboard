// Quiz: quick 10-question rounds on the words you've studied. Multiple choice, typed and spoken answers.
// The quiz gets harder as you learn more words (5 levels). Results are saved per person and sync with accounts.
(function(){
const root=document.getElementById('wqApp');if(!root)return;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KEY='gd-wquiz',N=10;
let Z={v:1,w:{},rounds:[],updated:0};try{const z=JSON.parse(localStorage.getItem(KEY)||'null');if(z&&z.w)Z=Object.assign(Z,z)}catch(e){}
const save=()=>{Z.updated=Date.now();try{localStorage.setItem(KEY,JSON.stringify(Z))}catch(e){}};
const reload=()=>{try{const z=JSON.parse(localStorage.getItem(KEY)||'null');if(z&&z.w)Z=Object.assign({v:1,w:{},rounds:[]},z)}catch(e){}};

/* ---------- levels: the more words you've learnt, the harder the mix ---------- */
const LV=[
 {n:0,  name:'Starter',  mix:{mcDE:4,mcEN:4,typeEN:2},                                   strict:0,close:false,
  about:'Mostly multiple choice, both directions, plus two typed answers. Spelling is forgiving: missing umlauts and small typos are fine.'},
 {n:25, name:'Getting going', mix:{mcDE:2,mcEN:2,listen:2,typeEN:3,sayWord:1},           strict:0,close:true,
  about:'Adds listening (hear the German, pick the meaning) and your first spoken answer. The wrong options now look more alike.'},
 {n:50, name:'Building', mix:{mcEN:1,listen:1,gapMC:2,typeEN:3,sayWord:2,dict:1},          strict:1,close:true,
  about:'Fill gaps in real lines from the documentary, write down a word you hear, and more speaking. Typos now count as wrong.'},
 {n:100,name:'Confident',mix:{gapMC:1,gapType:2,typeEN:2,dict:2,sayWord:1,sayGap:2},      strict:2,close:true,
  about:'Type the missing word into documentary lines, and say whole sentences out loud with the gap filled in. Umlauts and articles (der/die/das) now count.'},
 {n:150,name:'Posh',     mix:{gapType:3,typeEN:2,dict:2,sayGap:2,sayWord:1},               strict:2,close:true,
  about:'No multiple choice at all: everything is typed or spoken, mostly in full sentences.'}];
const KIND={mcDE:'Pick the meaning',mcEN:'Pick the German',typeEN:'Type the German',listen:'Listen and pick the meaning',dict:'Listen and type',
 gapMC:'Fill the gap',gapType:'Type the missing word',sayWord:'Say it in German',sayGap:'Say the whole line'};

const SRS=()=>window.SRS;
const words=()=>{const s=SRS();if(!s)return [];const lv2=s.level2&&s.level2();return (lv2?s.all:s.all.slice(0,100))};
const stat=r=>{const s=SRS();return s?s.status(r):'new'};
const learntN=()=>words().filter(w=>['learnt','mastered'].includes(stat(w.rank))).length;
const pool=()=>words().filter(w=>stat(w.rank)!=='new');
const levelFor=n=>{let i=0;LV.forEach((l,j)=>{if(n>=l.n)i=j});return i};

/* ---------- word helpers ---------- */
const short=en=>[...new Set(en.replace(/\s*\([^)]*\)/g,'').split(';')[0].split(',').map(x=>x.trim()).filter(Boolean))].join(', ')||en;
const isNoun=w=>/^(der|die|das) /.test(w.w);
const sayable=w=>{if(w.w.includes('/'))return null;if(/-$/.test(w.w))return (w.forms||[])[0]||null;return w.w};
const parts=w=>w.w.split('/').map(x=>x.trim()).filter(Boolean).map(x=>/-$/.test(x)?((w.forms||[])[0]||null):x).filter(Boolean);
const fold=s=>s.toLowerCase().replace(/ä/g,'a').replace(/ö/g,'o').replace(/ü/g,'u').replace(/ß/g,'ss').replace(/ae/g,'a').replace(/oe/g,'o').replace(/ue/g,'u');
const clean=s=>s.toLowerCase().replace(/[’`]/g,"'").replace(/[^\p{L}' ]/gu,' ').replace(/\s+/g,' ').trim();
const lev=(a,b)=>{const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 9;let p=[...Array(n+1).keys()];for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]};
const rxF=f=>new RegExp('(^|[^\\p{L}])('+f.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).sort((a,b)=>b.length-a.length).join('|')+')(?=[^\\p{L}]|$)','iu');
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const tokens=s=>s.toLowerCase().replace(/ß/g,'ss').replace(/[„“"«»…–—\-]/g,' ').replace(/[^\p{L}\p{N} ]/gu,' ').split(/\s+/).filter(Boolean);

// Compare a typed answer with what's expected. strict 0: umlauts optional, 1 typo ok; 1: umlauts optional (flagged); 2: umlauts and articles needed.
function judge(typed,expects,strict,noun){
 const t=clean(typed);if(!t)return {ok:false,why:'No answer typed.'};
 for(const e of expects){const c=clean(e);
  if(t===c)return {ok:true};
  const art=/^(der|die|das) /.test(c),bare=art?c.replace(/^(der|die|das) /,''):c;
  if(art&&t===bare)return strict>=2?{ok:false,why:`You need the article too: <b>${esc(e)}</b>. Learn nouns with der/die/das, it tells you the gender.`}:{ok:true,tip:`Right! Next time add the article: <b>${esc(e)}</b>.`};
  if(art&&/^(der|die|das) /.test(t)&&t.replace(/^(der|die|das) /,'')===bare)return strict>=1?{ok:false,why:`Right noun, wrong gender: it's <b>${esc(e)}</b>.`}:{ok:true,tip:`Right word, but it's <b>${esc(e)}</b>, not ${esc(typed)}.`};
  const uml=x=>x.replace(/ae/g,'ä').replace(/oe/g,'ö').replace(/ue/g,'ü');if(uml(t)===c||uml(t).replace(/ss/g,'ß')===c)return {ok:true,tip:`Right! (ae/oe/ue is fine when you can't type umlauts: it's <b>${esc(e)}</b>.)`};
  const tf=fold(t),cf=fold(c),tfb=fold(t.replace(/^(der|die|das) /,'')),cfb=fold(bare);
  if(tf===cf||(art&&strict<2&&tfb===cfb)){if(c.replace(/ß/g,'ss')===t)return {ok:true,tip:`Spelt the posh way it's <b>${esc(e)}</b>, with ß.`};
   return strict>=2?{ok:false,why:`Nearly! Watch the umlaut/ß: it's <b>${esc(e)}</b>.`}:{ok:true,tip:`Right! It's spelt <b>${esc(e)}</b>: ä, ö and ü change the sound, so it's worth getting them right.`}}
  if(strict===0&&cfb.length>=5&&lev(tfb,cfb)===1)return {ok:true,tip:`Right, with a small typo: it's <b>${esc(e)}</b>.`};
 }
 const near=expects.find(e=>lev(fold(clean(t)),fold(clean(e)))<=2);
 return {ok:false,why:near?`Close, but not quite: it's <b>${esc(near)}</b>.`:''};
}

/* ---------- building a round ---------- */
function pickTargets(P,n,prefer){
 const now=Date.now(),wt=w=>{const r=Z.w[w.rank]||{ok:0,bad:0,t:0};let x=1+Math.max(0,r.bad*2-r.ok)+(r.t?0:1)+(stat(w.rank)==='learning'?1:0);if(r.t&&now-r.t<36e5)x*=.4;return x};
 let out=[];const P2=prefer&&prefer.length?prefer.slice():[];
 while(out.length<n&&P2.length)out.push(P2.splice(Math.floor(Math.random()*P2.length),1)[0]);
 let rest=P.filter(w=>!out.includes(w));
 while(out.length<n&&rest.length){const tot=rest.reduce((a,w)=>a+wt(w),0);let r=Math.random()*tot,i=0;for(;i<rest.length-1;i++){r-=wt(rest[i]);if(r<=0)break}out.push(rest.splice(i,1)[0])}
 while(out.length<n)out.push(P[Math.floor(Math.random()*P.length)]);return out}
function distract(w,k,close,fn){ // k wrong options, unique by label fn
 const lab=fn(w)||'',all=words().filter(x=>x!==w&&fn(x)&&fn(x).toLowerCase()!==lab.toLowerCase()&&short(x.en)!==short(w.en));
 const score=x=>{let s=Math.random();if(close){if(x.w[0]===w.w[0])s+=1;if(isNoun(x)===isNoun(w))s+=.8;if(Math.abs(x.w.length-w.w.length)<=2)s+=.5;if(stat(x.rank)!=='new')s+=.6}return s};
 const seen=new Set([lab.toLowerCase()]),out=[];for(const x of all.sort((a,b)=>score(b)-score(a))){const l=fn(x);if(seen.has(l.toLowerCase()))continue;seen.add(l.toLowerCase());out.push(x);if(out.length>=k)break}return out}
const EN_OK=new Set(['was','so','in','an','die','man','will','also','hat','war','am','um','bald','fast','is','nur','er','es','den','da','denn','wer','wo','alle','her','hin','mit','oder']);
function clipGap(w){ // a short line from the documentary containing this word
 const s=SRS();if(!s||!s.clipsOf)return null;const f=(w.forms||[]).filter(Boolean);if(!f.length)return null;const R=rxF(f);
 const cs=shuffle(s.clipsOf(w.rank)).filter(c=>c.de.split(/\s+/).length<=16&&R.test(c.de)&&!(EN_OK.has((c.de.match(R)||[])[2]?.toLowerCase())?false:R.test(c.en||'')));if(!cs.length)return null;
 const c=cs.sort((a,b)=>a.de.length-b.de.length)[Math.floor(Math.random()*Math.min(3,cs.length))];const m=c.de.match(R);const pre=c.de.slice(0,m.index+m[1].length);
 return {c,form:m[2],pre,post:c.de.slice(m.index+m[0].length),idx:tokens(pre).length}}
function build(kind,w,L){
 const lvl=LV[L],say=sayable(w);
 if((kind==='sayWord'||kind==='dict')&&!say)kind=kind==='dict'?'mcDE':'typeEN';
 if(kind==='listen'&&!say)kind='mcDE';
 if(kind==='gapMC'||kind==='gapType'||kind==='sayGap'){const g=clipGap(w);if(!g)kind=kind==='gapMC'?'mcEN':'typeEN';else{
  const gapHTML=`<span lang="de">${esc(g.pre)}<span class="gap">${kind==='sayGap'?'…':'_____'}</span>${esc(g.post)}</span>`;
  const q={kind,w,g,clip:g.c,word:gapHTML,hint:`<i>${esc(g.c.en)}</i>`,full:g.c.de};
  if(kind==='gapMC'){const mine=new Set((w.forms||[]).map(f=>f.toLowerCase())),f1=x=>{const f=(x.forms||[]).filter(f=>!/\s/.test(f)&&!mine.has(f.toLowerCase()));return f[0]||null};
   const opts=[g.form].concat(distract(w,3,true,f1).map(f1));
   q.type='mc';q.opts=shuffle([...new Set(opts)]);q.answer=g.form}
  else if(kind==='gapType'){q.type='type';q.expects=[g.form];q.hint+=`<br><button class="link" data-hint>Hint</button><span class="hintx" hidden> the dictionary form is <b>${esc(w.w)}</b> (${esc(short(w.en))})</span>`}
  else{q.type='say';q.text=g.c.de;q.hint+=`<br>Say the whole line out loud, with the missing word in it.`}
  return q}}
 const q={kind,w};
 if(kind==='mcDE'){q.type='mc';q.word=`<span lang="de">${esc(w.w)}</span>`;q.hint='What does this mean?';q.opts=shuffle([w].concat(distract(w,3,lvl.close,x=>short(x.en)))).map(x=>short(x.en));q.answer=short(w.en)}
 else if(kind==='listen'){q.type='mc';q.listen=say;q.word=`<button class="btn pri" data-play>▶ Play the word</button>`;q.hint='Listen, then pick what it means.';q.opts=shuffle([w].concat(distract(w,3,lvl.close,x=>short(x.en)))).map(x=>short(x.en));q.answer=short(w.en)}
 else if(kind==='mcEN'){q.type='mc';q.word=esc(short(w.en));q.hint='How do you say this in German?';q.opts=shuffle([w].concat(distract(w,3,lvl.close,x=>x.w))).map(x=>x.w);q.answer=w.w}
 else if(kind==='typeEN'){q.type='type';q.word=esc(short(w.en));q.hint='Type it in German.'+(isNoun(w)&&lvl.strict>=2?' Include der, die or das.':'');
  const same=words().filter(x=>short(x.en).toLowerCase()===short(w.en).toLowerCase());q.expects=[...new Set(same.flatMap(parts))];q.forms=w.forms||[]}
 else if(kind==='dict'){q.type='type';q.listen=say;q.word=`<button class="btn pri" data-play>▶ Play the word</button>`;q.hint='Write down the German word you hear.';q.expects=[say]}
 else if(kind==='sayWord'){q.type='say';q.word=esc(short(w.en));q.hint='Say it in German.'+(isNoun(w)?' Include der, die or das.':'');q.text=say}
 return q}
function makeRound(L,prefer){
 const P=pool(),lvl=LV[L],kinds=shuffle(Object.entries(lvl.mix).flatMap(([k,n])=>Array(n).fill(k)));
 const T=pickTargets(P,N,prefer);return kinds.map((k,i)=>build(k,T[i],L))}

/* ---------- state ---------- */
let R=null; // {L,qs,i,score,answered,res:[],missed:[]}
let sel=null; // chosen level on the start page
let rec=null;
const DLG=()=>window.DLG;
const hear=t=>{const d=DLG();if(d&&d.say)d.say(t,'f').catch(()=>{});else try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='de-DE';speechSynthesis.speak(u)}catch(e){}};
const vid=document.createElement('video');vid.playsInline=true;
const stopAll=()=>{try{vid.pause()}catch(e){}const d=DLG();if(d&&d.stop)d.stop();if(rec){try{rec.stop()}catch(e){}rec=null}};
function record(q,ok){const r=Z.w[q.w.rank]||{ok:0,bad:0,t:0};ok?r.ok++:r.bad++;r.t=Date.now();Z.w[q.w.rank]=r;save()}

const css=document.createElement('style');css.textContent=`
#wqApp .note{color:var(--mute);font-size:15px}
#wqApp .qwrap{max-width:720px}
#wqApp .qinfo{display:flex;justify-content:space-between;color:var(--mute);font-size:15px;margin-bottom:6px}
#wqApp .qbar{height:8px;border-radius:99px;background:var(--rule);overflow:hidden;margin-bottom:22px}#wqApp .qbar i{display:block;height:100%;background:light-dark(#6d8f5e,#8fb07f);transition:width .3s}
#wqApp .qkind{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:0 0 6px}
#wqApp .qword{font-size:clamp(26px,5vw,38px);line-height:1.25;margin:0 0 8px}
#wqApp .qword.line{font-size:clamp(20px,3.6vw,26px)}
#wqApp .hint{color:var(--mute);font-size:16px}
#wqApp .gap{display:inline-block;min-width:3.5em;border-bottom:2px solid var(--ink);text-align:center;color:var(--mute)}
#wqApp .opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
#wqApp .opt{font:18px Georgia,serif;text-align:left;padding:14px 16px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);cursor:pointer;min-height:54px}
#wqApp .opt:hover:not(:disabled){border-color:var(--ink)}
#wqApp .opt .k{color:var(--mute);font-size:13px;margin-right:8px}
#wqApp .opt.right{background:light-dark(#dcebd4,#2b3d26);border-color:light-dark(#8fb07f,#5c7d4f)}
#wqApp .opt.wrong{background:light-dark(#f3d9d1,#4a2c26);border-color:light-dark(#d79c8c,#8a4a3e)}
#wqApp .opt:disabled{cursor:default}
#wqApp .qin{display:flex;gap:8px;flex-wrap:wrap}
#wqApp .qin input{flex:1;min-width:200px;font:20px Georgia,serif;padding:12px 14px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink)}
#wqApp .uml{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;align-items:center}#wqApp .uml button[data-c]{font:17px Georgia,serif;width:40px;height:36px;border:1px solid var(--rule);border-radius:8px;background:var(--chip);color:var(--ink);cursor:pointer}
#wqApp .fb{border-radius:10px;padding:14px 16px;margin-top:16px;display:grid;gap:6px;font-size:16px;line-height:1.5}
#wqApp .fb:empty{display:none}
#wqApp .fb.ok{background:light-dark(#eef5ea,#1f2a1c);border:1px solid light-dark(#b9d3ad,#3d5636)}
#wqApp .fb.no{background:light-dark(#fbeeea,#2e1f1c);border:1px solid light-dark(#e3bfb4,#5a3a33)}
#wqApp .fb h3{margin:0;font-size:19px}
#wqApp .ctrls{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px}
#wqApp .lvl{flex:1;min-width:80px;max-width:180px;height:8px;border-radius:99px;background:var(--rule);overflow:hidden}#wqApp .lvl i{display:block;height:100%;width:0;background:var(--claret)}
#wqApp .ladder{display:grid;gap:8px;margin:14px 0}
#wqApp .rung{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;align-items:start;text-align:left;border:1px solid var(--rule);border-radius:10px;padding:12px 14px;background:var(--paper);color:var(--ink);font:16px/1.45 Georgia,serif;cursor:pointer}
#wqApp .rung[aria-pressed=true]{outline:2px solid var(--ink)}#wqApp .rung:disabled{opacity:.5;cursor:default}
#wqApp .rung .n{font-size:22px;font-weight:bold;color:var(--claret);grid-row:span 2}
#wqApp .rung .t{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}#wqApp .rung .d{color:var(--mute);font-size:15px}
#wqApp .chips{display:flex;flex-wrap:wrap;gap:6px}#wqApp .chip{background:var(--chip);border-radius:99px;padding:2px 10px;font-size:13px;color:var(--ink)}
#wqApp .pbar{height:8px;border-radius:99px;background:var(--rule);overflow:hidden;max-width:420px}#wqApp .pbar i{display:block;height:100%;background:var(--claret)}
#wqApp table{border-collapse:collapse;width:100%;max-width:720px;font-size:16px}#wqApp td,#wqApp th{text-align:left;padding:7px 8px;border-bottom:1px solid var(--rule);vertical-align:top}
#wqApp .big{font-size:44px;margin:4px 0}
`;document.head.appendChild(css);

/* ---------- start page ---------- */
function start(){
 stopAll();R=null;reload();const P=pool(),n=learntN(),cur=levelFor(n);if(sel==null||sel>cur)sel=cur;
 if(P.length<4){root.innerHTML=`<h2 style="font-size:26px;margin-top:0">Quiz</h2>
  <p style="font-size:17px;max-width:68ch">Quick 10-question rounds on the words you've studied, with multiple choice, typed and spoken answers. It gets harder the more words you learn.</p>
  <p style="font-size:17px"><b>Study at least 4 words to open it</b> (you've started ${P.length}).</p><p><button class="btn pri" id="goS">Go to Study</button></p>`;
  root.querySelector('#goS').onclick=()=>SRS()&&SRS().go('learn');return}
 const nx=LV[cur+1],last=(Z.rounds||[]).slice(-5).reverse();
 const best=L=>Math.max(-1,...(Z.rounds||[]).filter(r=>r.L===L).map(r=>r.s));
 root.innerHTML=`<div class="qwrap"><h2 style="font-size:26px;margin-top:0">Quiz</h2>
 <p style="font-size:17px;max-width:68ch">Ten quick questions on the words you've studied: some multiple choice, some typed, some spoken. The more words you've <i>learnt</i>, the harder it gets. Words you get wrong come up more often.</p>
 <p style="font-size:17px;margin-bottom:4px"><b>Your level: ${cur+1} · ${LV[cur].name}</b> <span class="note">· ${n} words learnt, ${P.length} studied</span></p>
 ${nx?`<div class="pbar"><i style="width:${Math.round((n-LV[cur].n)/(nx.n-LV[cur].n)*100)}%"></i></div><p class="note" style="margin-top:4px">Level ${cur+2} opens at ${nx.n} words learnt (${nx.n-n} to go).</p>`:'<p class="note">Top level reached. Sehr gut!</p>'}
 <div class="ladder">${LV.map((l,i)=>{const b=best(i);return `<button class="rung" data-l="${i}" aria-pressed="${i===sel}" ${i>cur?'disabled':''}><span class="n">${i+1}</span>
  <span class="t"><b>${l.name}</b><span class="note" style="margin:0">${i>cur?`opens at ${l.n} words learnt`:i===0?'always open':`from ${l.n} words learnt`}${b>=0?` · best ${b}/${N}`:''}</span></span>
  <span><span class="d">${l.about}</span><span class="chips" style="margin-top:6px">${Object.keys(l.mix).map(k=>`<span class="chip">${KIND[k]}</span>`).join('')}</span></span></button>`}).join('')}</div>
 <div class="ctrls"><button class="btn pri" id="go">Start a level ${sel+1} quiz →</button>${sel<cur?'<span class="note">(easier than your level)</span>':''}</div>
 ${last.length?`<h3 style="margin-top:26px;font-size:19px">Recent rounds</h3><table><tr><th>When</th><th>Level</th><th>Score</th></tr>${last.map(r=>`<tr><td>${new Date(r.t).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}</td><td>${r.L+1} · ${LV[r.L].name}</td><td>${r.s} / ${r.n}</td></tr>`).join('')}</table>`:''}
 <p class="note" style="margin-top:18px">Spoken answers use your microphone and the same marking as the Dialogues. The quiz doesn't change your Study schedule.</p></div>`;
 root.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{sel=+b.dataset.l;start()});
 root.querySelector('#go').onclick=()=>begin(sel)}
function begin(L,prefer){R={L,qs:makeRound(L,prefer),i:0,score:0,res:[]};show()}

/* ---------- a question ---------- */
function show(){
 stopAll();const q=R.qs[R.i];R.done=false;
 root.innerHTML=`<div class="qwrap"><section class="view" id="v-quiz"><div class="qinfo"><span>Question ${R.i+1} of ${R.qs.length}</span><span>Score ${R.score}</span></div><div class="qbar"><i style="width:${R.i/R.qs.length*100}%"></i></div>
 <p class="qkind">${KIND[q.kind]} · level ${R.L+1}</p>
 <p class="qword ${q.g?'line':''}">${q.word}</p><p class="hint" style="margin:0 0 16px">${q.hint}</p>
 ${q.clip?`<div class="ctrls" style="margin:-4px 0 16px"><button class="btn" data-clip>▶ Hear the clip</button><span class="note">(it gives the answer away, so try first)</span></div>`:''}
 <div id="ans">${answerUI(q)}</div><div class="fb" id="fb" aria-live="polite"></div>
 <div class="ctrls"><button class="btn" id="quit">End quiz</button></div></section></div>`;
 root.querySelector('#quit').onclick=()=>R.res.length?finish():start();
 const pb=root.querySelector('[data-play]');if(pb){pb.onclick=()=>hear(q.listen);setTimeout(()=>hear(q.listen),250)}
 const cb=root.querySelector('[data-clip]');if(cb)cb.onclick=()=>playClip(q.clip);
 const hb=root.querySelector('[data-hint]');if(hb)hb.onclick=()=>{hb.hidden=true;root.querySelector('.hintx').hidden=false};
 bindAnswer(q)}
function answerUI(q){
 if(q.type==='mc')return `<div class="opts">${q.opts.map((o,i)=>`<button class="opt" data-o="${i}"><span class="k">${i+1}</span><span ${q.kind==='mcEN'||q.kind==='gapMC'?'lang="de"':''}>${esc(o)}</span></button>`).join('')}</div>`;
 if(q.type==='type')return `<div class="qin"><input id="tin" lang="de" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Type in German…"><button class="btn pri" id="tgo">Check</button></div>
  <div class="uml">${['ä','ö','ü','ß'].map(c=>`<button data-c="${c}" type="button">${c}</button>`).join('')}<button class="link" id="idk" type="button" style="margin-left:8px">I don't know</button></div>`;
 return `<div class="ctrls" style="margin-top:0"><button class="btn pri" id="rec">● Record your answer</button><div class="lvl"><i id="lv"></i></div></div>
  <p class="note" id="rs">Press record, say it, and it stops by itself when you finish.</p>
  <p class="note"><button class="link" id="totype">Can't speak right now? Type it instead</button> · <button class="link" id="idk">I don't know</button></p>`}
function bindAnswer(q){
 if(q.type==='mc'){root.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{if(R.done)return;const o=q.opts[+b.dataset.o],ok=o===q.answer;
   root.querySelectorAll('.opt').forEach(x=>{x.disabled=true;if(q.opts[+x.dataset.o]===q.answer)x.classList.add('right')});if(!ok)b.classList.add('wrong');
   answered(q,ok,ok?'':`You picked <b>${esc(o)}</b>.`)});return}
 if(q.type==='type'){const i=root.querySelector('#tin');setTimeout(()=>i.focus(),50);
  root.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const s=i.selectionStart??i.value.length;i.value=i.value.slice(0,s)+b.dataset.c+i.value.slice(i.selectionEnd??s);i.focus();i.setSelectionRange(s+1,s+1)});
  const go=()=>{if(R.done)return;let j=judge(i.value,q.expects,LV[R.L].strict,isNoun(q.w));
   if(!j.ok&&q.kind==='typeEN'&&(q.forms||[]).some(f=>clean(f)===clean(i.value)))j={ok:true,tip:`<b>${esc(i.value)}</b> is a form of it. The dictionary form is <b>${esc(q.w.w)}</b>.`};
   i.disabled=true;root.querySelector('#tgo').disabled=true;answered(q,j.ok,j.why||'',j.tip||'',i.value)};
  root.querySelector('#tgo').onclick=go;i.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();go()}};
  root.querySelector('#idk').onclick=()=>{if(!R.done){i.disabled=true;answered(q,false,'')}};return}
 // spoken
 const rb=root.querySelector('#rec'),rs=root.querySelector('#rs');
 root.querySelector('#idk').onclick=()=>{if(!R.done){stopAll();answered(q,false,'')}};
 root.querySelector('#totype').onclick=()=>{stopAll();q.type='type';q.expects=q.g?[q.g.form]:[q.text];if(q.g)q.hint=q.hint.replace('Say the whole line out loud, with the missing word in it.','Type the missing word.');show()};
 rb.onclick=async()=>{const d=DLG();if(!d||!d.practise){rs.textContent='Speaking needs the Dialogues part of the app. Type it instead.';return}
  if(rec){rb.disabled=true;rb.textContent='Marking…';const r=rec;rec=null;try{const {sc}=await r.stop();spoken(q,sc)}catch(e){rs.textContent='Something went wrong ('+(e.message||e)+'). Try again.';rb.disabled=false;rb.textContent='● Record your answer'}return}
  try{d.stop&&d.stop();rec=d.practise(q.text,x=>{const l=root.querySelector('#lv');if(l)l.style.width=(x*100)+'%'},()=>{if(rec)rb.click()});await rec.start();rb.textContent='■ Stop';rs.textContent='Recording… speak now.'}
  catch(e){rec=null;rs.innerHTML='The microphone didn\'t start ('+esc(e.message||e)+'). Allow the microphone, or type it instead.'}}}
function spoken(q,sc){const rs=root.querySelector('#rs'),rb=root.querySelector('#rec');
 if(!sc||sc.total==null){rs.innerHTML='No words could be heard in that recording. Try again a bit louder and closer, or type it instead.';rb.disabled=false;rb.textContent='● Record again';return}
 const st=sc.status||[],good=s=>s==='ok'||s==='close'||s==='name',T=tokens(q.text);let ok,why='';
 if(q.kind==='sayGap'){const gi=q.g.idx,gs=st[gi];ok=good(gs)&&(sc.total>=50);
  why=!good(gs)?`The missing word, <b>${esc(q.g.form)}</b>, didn't come through clearly.`:`The missing word was right, but the rest of the line needs work (${sc.total}%). Try it again in Dialogues-style: listen, then copy.`}
 else{const noun=isNoun(q.w),need=noun&&LV[R.L].strict<2?[T.length-1]:T.map((_,i)=>i);ok=need.every(i=>good(st[i]))&&(sc.words||0)>=50;
  why=noun&&!good(st[0])&&good(st[T.length-1])?`Right noun, but say the article too: <b>${esc(q.text)}</b>.`:`I heard “${esc(sc.heard||'…')}”.`}
 const by=(window.DLG&&DLG.scoreHTML)?`<details style="margin-top:4px"><summary class="note">How it was marked</summary>${DLG.scoreHTML(sc)}</details>`:'';
 answered(q,ok,ok?'':why,ok&&sc.total<80?`Understood! Your pronunciation scored ${sc.total}%: play the word and copy it to push that up.`:'',null,by)}
function answered(q,ok,why,tip,typed,extra){
 R.done=true;if(ok)R.score++;R.res.push({q,ok});record(q,ok);
 const w=q.w,correct=q.g?esc(q.g.pre)+'<u>'+esc(q.g.form)+'</u>'+esc(q.g.post):esc(q.type==='mc'?q.answer:(q.kind==='typeEN'?q.expects.join(' / '):q.text||q.expects[0]));
 const fb=root.querySelector('#fb');fb.className='fb '+(ok?'ok':'no');
 fb.innerHTML=`<h3>${ok?['Richtig!','Genau!','Sehr gut!','Super!'][Math.floor(Math.random()*4)]:'Not quite'}</h3>
  ${!ok?`<div>${why?why+' ':''}The answer: <b lang="de">${correct}</b></div>`:''}${tip?`<div>${tip}</div>`:''}
  <div><b lang="de">${esc(w.w)}</b> = ${esc(w.en)}${sayable(w)?` <button class="iconb" data-say="${esc(sayable(w))}" aria-label="Hear it">▶</button>`:''}</div>
  ${!ok&&w.note?`<div class="note" style="margin:0">${esc(w.note)}</div>`:''}${q.g?`<div class="note" style="margin:0">${esc(q.g.c.en)} <button class="link" data-clip2>▶ Hear the clip</button></div>`:''}${extra||''}
  <div class="ctrls" style="margin-top:6px"><button class="btn pri" id="next">${R.i+1<R.qs.length?'Next question →':'See your score →'}</button><span class="note">or press Enter</span></div>`;
 fb.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>hear(b.dataset.say));const c2=fb.querySelector('[data-clip2]');if(c2)c2.onclick=()=>playClip(q.g.c);
 const nb=fb.querySelector('#next');nb.onclick=next;setTimeout(()=>nb.focus({preventScroll:true}),30);
 root.querySelector('.qbar i').style.width=((R.i+1)/R.qs.length*100)+'%';root.querySelector('.qinfo span:last-child').textContent='Score '+R.score;
 if(!ok&&q.listen)setTimeout(()=>hear(q.listen),300)}
function next(){if(!R)return;R.i++;if(R.i>=R.qs.length)finish();else show()}
function playClip(c){try{const d=DLG();if(d&&d.stop)d.stop();vid.src='clips/'+c.id+'.mp4';vid.currentTime=0;vid.play().catch(()=>hear(c.de))}catch(e){hear(c.de)}}

/* ---------- results ---------- */
function finish(){stopAll();const n=R.res.length,L=R.L;
 Z.rounds=(Z.rounds||[]).concat([{t:Date.now(),L,s:R.score,n}]).slice(-60);save();
 const miss=[...new Set(R.res.filter(r=>!r.ok).map(r=>r.q.w))],pct=n?R.score/n:0;
 const cur=levelFor(learntN());
 root.innerHTML=`<div class="qwrap"><h2 style="font-size:26px;margin-top:0">Quiz finished</h2>
 <p class="big">${R.score} / ${n}</p>
 <p style="font-size:17px">${pct>=.9?'Ausgezeichnet! That level is comfortable for you'+(L<cur?': try a harder one.':L<LV.length-1?'. Keep learning words to open the next level.':'. Top marks at the top level!'):pct>=.7?'Gut gemacht! A solid round.':pct>=.5?'Not bad. Go over the words below and try again.':'This level is a stretch right now. Review the words below in Study, then have another go.'}</p>
 ${miss.length?`<h3 style="font-size:19px;margin-top:20px">To go over</h3><table>${miss.map(w=>`<tr><td><b lang="de">${esc(w.w)}</b>${sayable(w)?` <button class="iconb" data-say="${esc(sayable(w))}" aria-label="Hear it">▶</button>`:''}</td><td>${esc(w.en)}</td></tr>`).join('')}</table>`:''}
 <div class="ctrls" style="margin-top:20px">${miss.length?'<button class="btn pri" id="again">Practise these again</button>':''}<button class="btn ${miss.length?'':'pri'}" id="new">New quiz</button><button class="btn" id="home">All levels</button></div></div>`;
 root.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>hear(b.dataset.say));
 const a=root.querySelector('#again');if(a)a.onclick=()=>begin(L,miss);
 root.querySelector('#new').onclick=()=>begin(L);root.querySelector('#home').onclick=()=>{R=null;start()};R=null}

document.addEventListener('keydown',e=>{if(root.closest('[hidden]')||!R)return;if(e.target.closest('input,textarea,select,button,summary'))return;
 if(R.done&&e.key==='Enter'){e.preventDefault();next();return}
 if(!R.done&&'1234'.includes(e.key)&&e.key.length===1){const b=root.querySelector(`.opt[data-o="${+e.key-1}"]`);if(b){e.preventDefault();b.click()}}});

window.WQ={open(){if(!R)start()},leave(){stopAll()},_R:()=>R,_judge:judge,_LV:LV,_levelFor:levelFor};
})();
