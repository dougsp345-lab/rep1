import {words} from './words.js';
import {bank, fresh, today, dateLabel, rejoin, start, current, total, choices,
  advance, select, skip, stats, dueIds, status, parseBackup} from './engine.js';

const $=q=>document.querySelector(q);
const root=$('#main'), dialog=$('#dialog');
const key='word-sense.v1';
const art={
  settings:'<circle cx="12" cy="12" r="3.2"/><path d="M10 3l.6-1h2.8l.6 1 .5 1.8 2 .8 1.8-.9 2 2-.9 1.8.8 2 1.8.5v3l-1.8.5-.8 2 .9 1.8-2 2-1.8-.9-2 .8-.5 1.8h-4l-.5-1.8-2-.8-1.8.9-2-2 .9-1.8-.8-2L2 14v-3l1.8-.5.8-2-.9-1.8 2-2 1.8.9 2-.8Z"/>',
  bookmark:'<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5z"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',
  link:'<path d="M13 4h7v7M20 4 9 15m0-10H4v15h15v-5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
  star:'<path d="m12 1 2.8 8.2L23 12l-8.2 2.8L12 23l-2.8-8.2L1 12l8.2-2.8z" fill="currentColor" stroke="none"/>'
};
const icon=(name,size=19)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${art[name]}</svg>`;
$('.settings').innerHTML=icon('settings',21);
const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const emph=(txt,term)=>escape(txt).replace(new RegExp('(?<![a-z])'+term+'(?![a-z])','ig'),m=>'<strong>'+m+'</strong>');
const authors=[...new Set(words.map(w=>w.author))].sort();
const options=(all,val)=>all.map(x=>`<option ${x===val?'selected':''}>${escape(x)}</option>`).join('');
const action=(label,what='next',style='primary')=>`<button class="${style}" data-do="${what}">${label}${style==='primary'?icon('arrow'):''}</button>`;
let s=fresh(), write=true, timer, toastTimer, pending=null, extra=null, filters={q:'',saved:false,author:''};
const isQuiz=()=>route()==='practice' || route()==='sentences';
function warn(message) { $('#notice').hidden=false; $('#notice').textContent=message; }
function flash(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent=message;
  toastTimer=setTimeout(()=>$('#toast').textContent='',2400);
}
function save() {
  if (!write) return;
  try {localStorage.setItem(key,JSON.stringify(s));}
  catch {write=false;warn('Temporary session. Browser storage is unavailable. Export progress in Settings before closing.');}
}
function load() {
  try {
    const raw=localStorage.getItem(key);
    if (raw) s=parseBackup(raw);
  } catch {
    write=false;
    warn('This browser could not load saved progress. Using a temporary session until you restore a backup or reset in Settings.');
  }
  rejoin(s);
  save();
}
function route() {
  const view=location.hash.slice(1);
  return ['library','progress','sentences'].includes(view)?view:'practice';
}
function go(view) {
  if (route()===view) render();
  else location.hash=view;
}
function saveButton(w) {
  const saved=s.saved.includes(w.id);
  const title=saved?'Remove bookmark':'Bookmark passage';
  return `<button type="button" data-do="bookmark" data-id="${w.id}" aria-pressed="${saved}" aria-label="${title}" title="${title}" class="icon mark ${saved?'saved':''}">${icon('bookmark',20)}</button>`;
}
function citation(w) {
  const text=w.quotation.split(' ').slice(0,6).join(' ');
  const href=`https://www.gutenberg.org/cache/epub/${w.ebook}/pg${w.ebook}.txt#:~:text=${encodeURIComponent(text)}`;
  return `<figure><blockquote>“${emph(w.quotation,w.form)}”</blockquote>
  <figcaption><b>${escape(w.author)}</b> · <i>${escape(w.work)}</i>${w.section?', '+escape(w.section):''}
  <a class="source" target="_blank" rel="noopener noreferrer" aria-label="Open source text in a new tab" title="${escape(w.edition)}, lines ${w.first_line}–${w.last_line}" href="${href}">${icon('link',15)}</a></figcaption>${saveButton(w)}</figure>`;
}
function quote(w,open) {
  if (open && s.settings.quotes && w.quotation.split(' ').length<=29) return citation(w);
  return `<details class="passage"><summary>${icon('book')} Read ${escape(w.author)}${icon('down',16)}</summary>${citation(w)}</details>`;
}
function heading(title,sub) {
  return `<div class="valley"><div class="hero"><h1 class="${title.length>9?'long':''}">${escape(title)}</h1>
    <div class="pos">${escape(sub)}</div></div></div>`;
}
function progressLine(name,number,count,isIntro) {
  const bars=Array.from({length:count},(_,i)=>`<i class="${i<number-1?'past':i===number-1&&!isIntro?'now':''}"></i>`).join('');
  return `<div class="meter"><div><span>${name}</span><span>${isIntro?'Preview':number+' of '+count}</span></div>
    <div class="segments" aria-hidden="true">${bars}</div></div>`;
}
function deck() {return route()==='sentences'?extra:s;}
function hint(what) {
  return `<div class="keys" aria-hidden="true">${what==='choose'?'<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> to choose &nbsp; <kbd>0</kbd> to skip':'<kbd>Space</kbd> to '+what}</div>`;
}
function reading(t,w) { return t.variant?w.second:w; }
function showTitle(t,w,feedback=false) {
  if (feedback || !['passage','fill'].includes(t.type)) return heading(w.word,w.pos);
  if (t.type==='passage') return `<div class="excerpt"><h1>${emph(reading(t,w).context,w.word)}</h1></div>`;
  return `<div class="excerpt"><h1>${escape(w.example).replace('___','<span class="blank" aria-label="blank">_____</span>')}</h1></div>`;
}
function buttonList(t) {
  const list=choices(t);
  return `<section class="answers" aria-label="Answer choices" aria-live="polite">${t.order.map((v,i)=>
    `<button class="option" data-do="answer" data-choice="${v}"><span class="num">${i+1}</span><span>${escape(list[v])}</span></button>`).join('')}</section>
    <button class="plain unknown" data-do="unknown">I don’t know</button>${hint('choose')}`;
}
function prompt(t,w,shown) {
  if (t.type==='teach') return `<div class="lesson"><h2>${escape(w.definition)}</h2><p>${escape(w.contrast)}</p></div>${action('Got it')}${hint('continue')}`;
  if (t.type==='recall') return shown?
    `<section class="lesson"><h2>${escape(w.definition)}</h2><p>Did you recall this meaning before looking?</p></section>
    <div class="self">${action('Not yet','unknown','soft')}${action('I recalled it','recall')}</div>`:
    `<p class="prompt">Say the meaning in your own words.</p>${action('Check my answer','reveal')}${hint('reveal')}`;
  const ask=t.type==='passage'?reading(t,w).question:t.type==='fill'?'Which word completes the passage?':shown?'Which meaning fits best?':'Try to recall the meaning.';
  return `<p class="prompt">${escape(ask)}</p>`+(shown?buttonList(t):
    `<div class="hold">${action('Show choices','reveal','soft')}
       <p>Choices appear after ${s.settings.delay} seconds.</p>${hint('reveal')}</div>`);
}
function feedback(t,w,a,last) {
  const correct=a.choice===0, missed=a.choice===-1;
  const label=a.guess?'Marked as a guess':correct?'Correct':missed?'For review':'Correct meaning';
  const why=t.type==='passage'?(t.variant?w.contrast:w.why):t.type==='fill'?w.clue:w.contrast;
  const example=t.type==='fill'?`<p class="used">${escape(w.example).replace('___','<strong>'+w.word+'</strong>')}</p>`:'';
  const target=t.type==='passage'?`<p class="used">${emph(reading(t,w).context,w.word)} <strong>${escape(choices(t)[0])}</strong></p>`:'';
  return `<section class="feedback" role="status">
      <div class="result ${(correct&&!a.guess)?'right':'review'}">${icon(correct&&!a.guess?'check':'book',18)}${label}</div>
      <h2>${escape(w.definition)}</h2>${example}${target}<p>${escape(why)}</p></section>
      <div class="actions">${action(last?'See results':'Continue')}
      ${correct && t.type!=='recall'?`<button data-do="guess" aria-pressed="${a.guess}" class="plain">${a.guess?'Undo guess':'I guessed'}</button>`:''}</div>
      ${quote(w,correct&&!a.guess)}${hint('continue')}`;
}
function quiz(state) {
  const t=current(state),a=state.active;
  if (!t) return results(state);
  const w=bank.get(t.id), intro=t.type==='teach', placement=state.mode==='placement';
  const title=state===extra?'Sentence practice':placement?'Placement':intro?'New word':
    t.type==='fill'?'In context':t.type==='passage'?'Reading check':t.type==='recall'?'Recall':
    t.newWord?'First review':s.cards[w.id]?.due<=today()?'Due review':'Practice';
  const shown=a.shown || ['passage','fill'].includes(t.type) || (s.settings.delay===0 && t.type==='meaning');
  if (!shown && !a.answer && t.type==='meaning') {
    timer=setTimeout(()=>{
      if (isQuiz() && t===current(deck()) && !dialog.open && !document.hidden) reveal();
    },s.settings.delay*1000);
  }
  const skipLink=placement&&!a.answer?'<button class="plain skip-place" data-do="skip">Skip placement</button>':
    state===extra?'<a class="plain skip-place" href="#practice">Return to practice</a>':'';
  return `<div class="play ${a.answer?'responded':''}">${progressLine(title,a.records.length+1,total(state),intro)}
     ${showTitle(t,w,!!a.answer)}
     <div class="task">${a.answer?feedback(t,w,a.answer,a.queue.length===1):prompt(t,w,shown)}${skipLink}</div></div>`;
}
function reveal() {
  const a=deck().active;
  if (!a || !current(deck()) || a.answer) return;
  a.shown=true;save();render(false);
}
function beginExtra() {
  const random=words.map(w=>[Math.random(),w]).sort(([a],[b])=>a-b).slice(0,8);
  const queue=random.map(([,w])=>{
    const order=[0,1,2];
    if (Math.random()<.5) order.reverse();
    // Choosing a random rotation and direction ensures equal positions.
    const shift=Math.floor(Math.random()*3);
    return {id:w.id,type:'fill',order:order.slice(shift).concat(order.slice(0,shift)),variant:0};
  });
  extra={mode:'extra',active:{queue,answer:null,records:[]}};
}
function extraNext() {
  const a=extra.active;
  if (!a.answer) return;
  a.records.push({id:current(extra).id, pass:a.answer.choice===0 && !a.answer.guess});
  a.queue.shift();a.answer=null;
  if (!a.queue.length) {extra.summary={kind:'extra',records:a.records};extra.active=null;}
}
function wordButtons(ids) {
  return `<div class="chips">${ids.map(id=>`<button class="chip" data-do="inspect" data-id="${id}">${bank.get(id).word}</button>`).join('')}</div>`;
}
function results(state) {
  const z=state.summary;
  if (!z) return `<div class="play">${heading('Up to date','Reviews')}<p>No more words are due right now.</p>
    ${action('Practice sentences','sentences')}<p><a href="#progress">View progress</a></p></div>`;
  const placement=z.kind==='placement', bonus=z.kind==='extra', skipped=placement&&z.skipped;
  const missed=new Set();
  z.records.forEach(r=>r.pass?missed.delete(r.id):missed.add(r.id));
  const count=z.records.filter(r=>r.pass).length;
  const delayed=z.records.filter(r=>r.counted&&r.pass).length;
  let title=skipped?'Ready to begin':placement?'Placement complete':bonus?'Passages complete':'Round complete';
  let message=skipped?'Start with a few words at a time. Your reviews will adapt as you go.':
    placement?`You got ${z.core} of 6 core words and ${z.advanced} of 6 advanced words right. ${s.level==='Advanced'?'We’ll favor advanced vocabulary.':s.level==='Core'?'We’ll start with core vocabulary.':'We’ll mix core and advanced words.'}`:
    bonus?'These optional questions leave your review dates unchanged.':
    delayed?`You remembered ${delayed} ${delayed===1?'word':'words'} from earlier days.`:
    'Your next round will mix in new examples and reviews.';
  const st=stats(s);
  if (!bonus && !placement && st.due) message+=' '+st.due+' due for review.';
  else if (!bonus && !placement && st.seen) message+=' Next review on '+dateLabel(st.next)+'.';
  return `<div class="play finish">${heading(skipped?'Ready':count+' / '+z.records.length,skipped?'Practice':'Correct without guessing')}
    <div class="task"><h2>${title}</h2><p>${message}</p>
      ${missed.size?`<h3>Worth another look</h3>${wordButtons([...missed])}`:''}
      <div class="endrow">${action(bonus?'Practice again':placement?'Begin practice':'Another round',bonus?'sentences':'start')}${action(bonus?'Return to practice':'Finish',bonus?'back':'finish','soft')}</div>
      ${bonus?'':'<button class="plain" data-do="sentences">Practice sentences</button>'}</div></div>`;
}
function section(eyebrow,title,detail) {
  return `<div class="section-title"><div class="over">${eyebrow}</div><h1>${title}</h1><p>${detail}</p></div>`;
}
function library() {
  return `<div class="page">${section('40 words','Reading library','Explore the words and the passages that illustrate them.')}
    <div class="filters">
      <label class="search">${icon('search')}<input type="search" id="query" aria-label="Search words and passages" placeholder="Find a word or passage" value="${escape(filters.q)}"></label>
      <select id="author" aria-label="Filter by author"><option value="">All authors</option>${options(authors,filters.author)}</select>
      <button class="soft saved-filter" data-do="saved" aria-pressed="${filters.saved}">${icon('bookmark',17)} Saved</button>
    </div>
    <div id="shelf">${shelf()}</div></div>`;
}
function shelf() {
  const norm=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const q=norm(filters.q.trim());
  const items=words.filter(w=>(!filters.author || w.author===filters.author) &&
    (!filters.saved || s.saved.includes(w.id)) &&
    norm([w.word,w.definition,w.author,w.quotation,w.work].join(' ')).includes(q))
    .sort((a,b)=>Number(b.word.startsWith(q))-Number(a.word.startsWith(q)) || a.word.localeCompare(b.word));
  return `<div class="shelf-top"><span aria-live="polite">${items.length} ${items.length===1?'word':'words'}</span>
    ${items.length===words.length?'':action('Clear filters','clear','plain')}</div>`+
    (items.length?items.map(w=>`<div class="row">
        <button class="entry" data-do="inspect" data-id="${w.id}"><b>${w.word}</b>
        <span>${escape(w.definition)}</span></button>${saveButton(w)}</div>`).join(''):
    `<div class="empty">${filters.saved&&!s.saved.length?'Bookmark a passage to find it here.':'No matching words.'}</div>`);
}
function progress() {
  const st=stats(s);
  const placed=s.mode==='placement';
  const answer=s.active?.answer;
  const note=placed?'Finish placement to set your starting mix.':!st.seen?'Start a round to meet your first words.':
    st.due?`${st.due} ${st.due===1?'word is':'words are'} due today.`:`Your next scheduled review is ${dateLabel(st.next)}.`;
  const info=[['Introduced',st.seen],['Remembered',st.remembered],['In context',st.transferred],['Retained',st.retained]];
  const review=Object.keys(s.cards).filter(id=>s.cards[id].needsHelp);
  const saved=s.saved;
  return `<div class="page progress">${section('Your progress',st.seen+' of 40 words',note)}
    <div class="counts">${info.map(([k,n])=>`<div><div class="big">${n}</div><span>${k}</span></div>`).join('')}</div>
    <div class="progress-actions">${action(placed?'Resume placement':s.active?'Resume round':'Start a round',s.active?'back':'start')}
      ${action('Practice sentences','sentences','soft')}</div>
    <p class="caption">Sentence practice is optional. It leaves your review dates unchanged.</p>
    ${answer?'<p class="caption">Continue past your latest answer to add it to these totals.</p>':''}
    ${st.due?`<h2>Due for review</h2>${wordButtons(dueIds(s))}`:''}
    ${review.length?`<h2>Worth another look</h2>${wordButtons(review)}`:''}
    ${saved.length?`<h2>Saved passages</h2>${wordButtons(saved)}`:''}
    <details class="measure"><summary>How learning is measured ${icon('down')}</summary>
      <p><b>Introduced</b> counts words you have met in placement or practice.</p>
      <p><b>Remembered</b> requires three successful due reviews on different days, including a gap of at least a week.</p>
      <p><b>In context</b> counts words understood in a sentence after at least a week. After a miss, a second passage gives you a fresh try. Further practice alternates the two.</p>
      <p><b>Retained</b> requires both plus another correct review after at least 30 days. A missed due review reopens the word.</p>
      <p>A correct guess gets more practice. Extra rounds never advance review dates.</p>
    </details><p class="caption">One learner per browser. Back up your progress in Settings.</p></div>`;
}
function render(focus=true) {
  clearTimeout(timer);
  const view=route();
  if (view==='sentences' && !extra) beginExtra();
  if (view==='practice' && s.active && s.active.day!==today() && s.mode==='practice') {
    rejoin(s);save();
  }
  document.querySelectorAll('nav a').forEach(a=>{
    if (a.id===(view==='sentences'?'practice':view)) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  root.innerHTML=view==='library'?library():view==='progress'?progress():quiz(deck());
  if (focus) {root.focus({preventScroll:true});window.scrollTo(0,0);}
}
function modal(title,content,kind) {
  clearTimeout(timer);
  dialog.dataset.kind=kind;
  dialog.innerHTML=`<header><h2 id="dialog-heading">${escape(title)}</h2>
    <button class="icon" data-do="close" aria-label="Close">${icon('close',23)}</button></header>${content}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
}
function inspect(id) {
  const w=bank.get(id),c=s.cards[id];
  modal(w.word,`<div class="meta">${w.pos} · ${w.band} · ${status(c)}</div>
    <h3 class="def">${escape(w.definition)}</h3>
    <p>${escape(w.contrast)}</p>${citation(w)}
    <p class="caption">${escape(w.edition)} · Project Gutenberg, lines ${w.first_line}–${w.last_line}</p>
    ${c?`<p class="caption">Next review · ${c.due<=today()?'Due today':dateLabel(c.due)}</p>`:''}`,'word');
}
function settings() {
  const cfg=s.settings;
  const toggle=(k,label)=>`<label class="setting">${label}<input type="checkbox" id="${k}" ${cfg[k]?'checked':''}></label>`;
  modal('Settings',`<p class="caption">Try to recall the meaning before the choices appear. You can reveal them early at any time.</p>
    <label class="setting">Show choices<select id="delay">${[0,2,4,8].map(n=>`<option value="${n}" ${cfg.delay===n?'selected':''}>${n?'After '+n+' seconds':'Immediately'}</option>`).join('')}</select></label>
    ${toggle('quotes','Show short passages after success')}
    ${toggle('reading','Include the five Reading words')}
    <label class="setting">Favorite author<select id="favorite"><option value="">No preference</option>${options(authors,cfg.author)}</select></label>
    <p class="caption">Your favorite author gets priority when choosing between new words of similar difficulty.</p>
    <h3>Progress</h3><p class="caption">Saved in this browser only. Export a backup to move between devices.</p>
    <div class="backups">${action('Export','export','soft')}${action('Restore','import','soft')}<input type="file" id="file" hidden accept=".json,application/json">${action('Reset','reset','plain danger')}</div>
    <p id="file-message" role="alert"></p>
    <details class="measure"><summary>How to play ${icon('down')}</summary>
      <p>Start with twelve placement questions. Then practice up to eight questions per round, with up to two new words. Review on later days to make the meanings stick.</p>
      <p>Press Space to reveal choices or continue. Use 1, 2 or 3 to answer, and 0 to pass. Mark a correct guess so it gets another look.</p>
      <p>Save a passage with the bookmark. The arrow by the author opens the source text. Try an extra round of sentences from Progress at any time.</p></details>
    ${action('Done','close')}`,'settings');
}
function confirmChange(kind) {
  const reset=kind==='reset';
  modal(reset?'Reset progress?':'Restore backup?',`<p>${reset?'This clears placement, reviews, bookmarks and settings for Word &amp; Sense in this browser.':'This backup contains '+Object.keys(pending.cards).length+' introduced words. Restoring it will replace your current progress and settings.'}</p>
    <div class="endrow">${action('Cancel','settings','soft')}${action(reset?'Reset progress':'Restore progress',reset?'clear-all':'apply','primary')}</div>`,'confirm');
}
function download() {
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));
  link.download='word-and-sense-'+new Date(today()*86400000).toISOString().slice(0,10)+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function replaceAll(data) {
  s=rejoin(data);write=true;
  $('#notice').hidden=true;extra=null;pending=null;
  filters={q:'',saved:false,author:''};
  save();dialog.close();go('practice');
}
function bookmark(id) {
  const adding=!s.saved.includes(id);
  s.saved=adding?[...s.saved,id]:s.saved.filter(i=>i!==id);
  save();
  if (route()==='library') $('#shelf').innerHTML=shelf();
  document.querySelectorAll('.mark').forEach(el=>{
    if (el.dataset.id===id) {
      const label=adding?'Remove bookmark':'Bookmark passage';
      el.setAttribute('aria-pressed',String(adding));
      el.setAttribute('aria-label',label);el.title=label;el.classList.toggle('saved',adding);
    }
  });
  if (!dialog.open) flash(adding?'Passage saved':'Bookmark removed');
}
function act(name,data={}) {
  const state=deck(),a=state.active;
  switch(name) {
    case 'settings': settings();return;
    case 'close': dialog.close();return;
    case 'inspect': inspect(data.id);return;
    case 'bookmark': bookmark(data.id);return;
    case 'saved': filters.saved=!filters.saved;render(false);return;
    case 'clear': filters={q:'',saved:false,author:''};render(false);return;
    case 'export': download();return;
    case 'import': $('#file').click();return;
    case 'reset': confirmChange('reset');return;
    case 'clear-all': replaceAll(fresh());return;
    case 'apply': if (pending) replaceAll(pending);return;
    case 'finish': go('progress');return;
    case 'back': go('practice');return;
    case 'sentences': beginExtra();go('sentences');return;
    case 'start': start(s);save();go('practice');return;
    case 'skip': skip(s);break;
    case 'reveal': reveal();return;
    case 'unknown': select(state,-1);break;
    case 'recall': select(state,0);break;
    case 'answer': select(state,Number(data.choice));break;
    case 'guess':
      if (a?.answer?.choice===0) a.answer.guess=!a.answer.guess;
      save();render(false);return;
    case 'next': if (state===extra) extraNext();else advance(s);break;
    default: return;
  }
  save();render();
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-do]');
  if (button) act(button.dataset.do,button.dataset);
});
document.addEventListener('input',e=>{
  if(e.target.id==='query') {filters.q=e.target.value;$('#shelf').innerHTML=shelf();}
});
document.addEventListener('change',async e=>{
  const el=e.target;
  switch(el.id) {
    case 'author': filters.author=el.value;$('#shelf').innerHTML=shelf();return;
    case 'favorite': s.settings.author=el.value;break;
    case 'delay': s.settings.delay=Number(el.value);break;
    case 'reading':case 'quotes':s.settings[el.id]=el.checked;break;
    case 'file':
      if (!el.files[0]) return;
      try {
        if (el.files[0].size>1000000) throw Error();
        pending=parseBackup(await el.files[0].text());
        if (dialog.open) confirmChange('restore');
      } catch {
        if ($('#file-message')) $('#file-message').textContent='Choose a valid Word & Sense backup. Your progress is unchanged.';
        el.value='';
      }
      return;
    default:return;
  }
  save();
});
document.addEventListener('keydown',e=>{
  if (!isQuiz() || dialog.open || e.altKey || e.ctrlKey || e.metaKey ||
      e.target.closest('input,select,textarea,summary,a')) return;
  const space=e.code==='Space'||e.key===' ';
  if (space && e.target.closest('button')) return;
  if (!space && !['0','1','2','3'].includes(e.key)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (space) {
    const b=root.querySelector('[data-do="next"],[data-do="reveal"],[data-do="start"]');
    b?.click();
  } else {
    const i=Number(e.key);
    if (i===0) root.querySelector('[data-do="unknown"]')?.click();
    else root.querySelectorAll('.option')[i-1]?.click();
  }
});
dialog.addEventListener('close',()=>{
  if (dialog.dataset.kind==='word' && route()==='library') return;
  render(false);
});
dialog.addEventListener('click',e=>{
  const r=dialog.getBoundingClientRect();
  if (e.target===dialog && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) dialog.close();
});
window.addEventListener('hashchange',()=>{if (dialog.open) dialog.close();render();});
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) clearTimeout(timer);
  else if (!dialog.open && isQuiz()) render(false);
});
window.addEventListener('storage',e=>{
  if (e.key!==key || !write) return;
  try {
    s=rejoin(parseBackup(e.newValue));if(dialog.open) dialog.close();render(false);
    flash('Progress updated in another tab');
  } catch {
    write=false;warn('Saved data changed elsewhere. Refresh to reconnect. This session is temporary.');
  }
});
load();render(false);
