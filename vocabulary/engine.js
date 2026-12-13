import {words} from './words.js';

export const bank = new Map(words.map(w => [w.id, w]));
export const gaps = [1, 3, 7, 14, 30, 60, 120];
const diagnostic = words.filter(w => w.diagnostic);
const DAY = 86400000;
export function today(t = new Date()) {
  return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY;
}
export function dateLabel(day) {
  return new Date(day * DAY).toLocaleDateString(undefined, {month:'short', day:'numeric', timeZone:'UTC'});
}
export function fresh() {
  return {version:1, mode:'placement', level:'Core', cards:{}, saved:[], settings:{
    delay:4, quotes:true, author:'', reading:true
  }, rounds:0, turns:0, introduced:0, checks:0, correctChecks:0, active:null, summary:null};
}

function shuffle(items) {
  const a = items.slice();
  for (let i=a.length-1; i>0; i--) {
    const j = Math.floor(Math.random() * (i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}
function task(w, type, variant=0) {
  return {id:w.id, type, variant, order:shuffle([0,1,2])};
}
export function choices(t) {
  const w = bank.get(t.id);
  if (t.type==='passage') return t.variant?w.second.answers:w.answers;
  if (t.type==='fill') return w.fill;
  return w.meanings[t.variant];
}
function learn(s, id, day) {
  return s.cards[id] ??= {
    first:day, due:day+1, lastDay:day, step:0, lastTurn:-1, tries:0, glosses:0, history:[],
    streak:0, remembered:false, retained:false, passage:null, readings:0, placement:null,
    needsHelp:false, retry:-1, missed:0, sameMisses:0, pauseUntil:0, checked:-1
  };
}
export function dueIds(s, day=today()) {
  return Object.keys(s.cards).filter(id => s.cards[id].due<=day)
    .sort((a,b)=> s.cards[a].due-s.cards[b].due || Number(s.cards[b].needsHelp)-Number(s.cards[a].needsHelp));
}
function pickNew(s, count) {
  // Band order advances only as new entries are introduced.
  const cycle = {Core:['Core'], Mixed:['Core','Advanced'], Advanced:['Advanced','Advanced','Core','Advanced']}[s.level];
  const open = words.filter(w=>!s.cards[w.id] && (s.settings.reading || w.band!=='Reading'));
  const result=[];
  for (let i=0; i<count && open.length; ++i) {
    const n=s.introduced+i;
    const reading = s.settings.reading && (n+1)%5===0;
    const band=reading?'Reading':cycle[(n-(s.settings.reading?Math.floor(n/5):0))%cycle.length];
    const ranked=open.filter(w=>w.band===band);
    const pool=ranked.length ? ranked : open.filter(w=>w.band!=='Reading');
    const word=pool.find(w=>w.author===s.settings.author) || pool[0] || open[0];
    result.push(word);
    open.splice(open.indexOf(word),1);
  }
  return result;
}
function review(s,id,day) {
  const c=s.cards[id], w=bank.get(id);
  const gap=day-c.lastDay;
  if (c.due<=day) {
    if (gap>=7 && !c.passage) return task(w,'passage',c.readings%2);
    if ([1,4,6].includes(c.step) && !c.needsHelp) return task(w,'recall');
  }
  const useExample = c.due>day && c.tries%2===1 && !c.needsHelp;
  return task(w,useExample?'fill':'meaning',c.glosses%2);
}
export function start(s, day=today()) {
  s.summary=null;
  let queue=[];
  if (s.mode==='placement') {
    queue=diagnostic.map(w=>task(w,'meaning'));
  } else {
    const due=dueIds(s,day);
    const familiar=due.findIndex(id=>!s.cards[id].needsHelp);
    if (familiar>0) due.unshift(...due.splice(familiar,1));
    const extra=Object.keys(s.cards).filter(id=>{
      const c=s.cards[id];
      return c.due>day && c.pauseUntil<=day && (c.retry<0 || c.retry<=s.turns || day>c.lastDay);
    }).sort((a,b)=>Number(s.cards[b].needsHelp)-Number(s.cards[a].needsHelp) ||
         s.cards[a].lastTurn-s.cards[b].lastTurn);
    const additions=pickNew(s,Math.max(0,Math.min(2,8-due.length)));
    const ids=[...due,...extra].slice(0,8-additions.length);
    queue=ids.map(id=>review(s,id,day));
    if (additions.length) {
      // Place explanations before the retrieval, with other words in between.
      const intro=additions.map(w=>task(w,'teach'));
      additions.forEach((w,i)=>{
        const pos=Math.min(queue.length,3+2*i);
        queue.splice(pos,0,task(w,ids.length<3?'fill':'meaning'));
      });
      queue.unshift(...intro);
    }
  }
  if (!queue.length) {s.active=null;return false;}
  s.active={day, queue, records:[], answer:null, shown:false};
  return true;
}
export const current=s=>s.active?.queue[0];
export const total=s=>s.active.records.length+s.active.queue.filter(t=>t.type!=='teach').length;
function place(s, skipped) {
  const score=b=>diagnostic.filter(w=>w.band===b && s.cards[w.id]?.placement===true).length;
  const core=score('Core'), advanced=score('Advanced');
  s.level=core>=5 && advanced>=5?'Advanced':core>=4?'Mixed':'Core';
  s.mode='practice';
  s.summary={kind:'placement',core,advanced,skipped,records:s.active.records};
  s.active=null;
}
export function skip(s) {
  if (s.mode==='placement' && s.active && !s.active.answer) place(s,true);
}
export function select(s,choice) {
  if (!s.active || s.active.answer || current(s).type==='teach') return;
  s.active.answer={choice,guess:false};
}
function schedule(s,c,pass,day,t) {
  // Only the first due response of the day changes a review interval.
  if (c.due>day || c.checked===day) return false;
  const gap=day-c.lastDay;
  c.lastDay=day;
  c.checked=day;
  c.history=[...c.history,pass].slice(-5);
  ++s.checks;
  if (pass) {
    ++s.correctChecks;
    ++c.streak;
    if (c.remembered && c.passage && gap>=30) c.retained=true;
    if (c.streak>=3 && gap>=7) c.remembered=true;
    c.step=Math.min(c.step+1,gaps.length-1);
    c.due=day+gaps[c.step];
  } else {
    c.streak=0;
    c.remembered=c.retained=false;
    c.step=c.step<3?0:c.step-2;
    c.due=day+1;
  }
  if (t.type==='passage') {c.passage=pass; ++c.readings;}
  if (s.checks%20===0) {
    const pct=s.correctChecks/20;
    if (pct<0.7) s.level=s.level==='Advanced'?'Mixed':'Core';
    if (pct>=0.9) s.level=s.level==='Core'?'Mixed':'Advanced';
    s.correctChecks=0;
  }
  return true;
}
function planRepair(s,w,c,t,day) {
  const a=s.active;
  c.retry=s.turns+3;
  const recurring=c.history.filter(x=>!x).length>=3;
  if (c.sameMisses>=2 || recurring) {
    c.pauseUntil=day+1;
    c.retry=-1;
    return;
  }
  if (a.queue.length<4) return;
  // A repair can replace only an optional practice item, never a due question.
  const replace=a.queue.findIndex((other,i)=>{
    const record=s.cards[other.id];
    return i>=3 && record && record.due>day && !record.needsHelp &&
      !a.records.some(r=>r.id===other.id) && !other.newWord;
  });
  if (replace>=0) {
    const retry=task(w,'meaning',t.type==='meaning'?1-t.variant:c.glosses%2);
    a.queue.splice(replace,1,retry);
  }
}
export function advance(s,day=today()) {
  const a=s.active,t=current(s);
  if (!t || (t.type!=='teach' && !a.answer)) return;
  const w=bank.get(t.id);
  const c=learn(s,t.id,day);
  a.queue.shift();
  if (t.type==='teach') {
    ++s.introduced;
    const next=a.queue.find(q=>q.id===t.id);
    if (next) next.newWord=true;
  } else {
    const pass=a.answer.choice===0 && !a.answer.guess;
    const placement=s.mode==='placement';
    if (placement) c.placement=pass;
    const counted=!placement && schedule(s,c,pass,day,t);
    c.lastTurn=++s.turns;
    ++c.tries;
    if (t.type==='meaning') ++c.glosses;
    if (c.missDay!==day) c.sameMisses=0;
    c.needsHelp=!pass;
    c.retry=-1;
    if (!pass) {
      ++c.missed;
      ++c.sameMisses;
      c.missDay=day;
    } else c.sameMisses=0;
    a.records.push({id:t.id,type:t.type,pass,counted,guess:a.answer.guess,added:!!t.newWord});
    if (!pass && !placement) planRepair(s,w,c,t,day);
    if (!pass && placement) c.retry=s.turns+3;
  }
  a.shown=false;
  a.answer=null;
  if (!a.queue.length) {
    if (s.mode==='placement') place(s,false);
    else {
      ++s.rounds;
      s.summary={kind:'round',records:a.records};
      s.active=null;
    }
  }
}
export function rejoin(s,day=today()) {
  if (!s.active && !s.summary) start(s,day);
  if (s.mode==='practice' && s.active && s.active.day!==day) {
    // A partially played round should not crowd out genuine reviews tomorrow.
    if (s.active.answer) advance(s,s.active.day);
    else if (current(s)?.type==='passage') ++s.cards[current(s).id].readings;
    start(s,day);
  }
  return s;
}
export function status(c) {
  return !c?'New':c.retained?'Retained':c.remembered?'Remembered':c.needsHelp?'Revisit':'Learning';
}
export function stats(s,day=today()) {
  const all=Object.values(s.cards);
  return {seen:all.length, due:dueIds(s,day).length, remembered:all.filter(c=>c.remembered).length,
    transferred:all.filter(c=>c.passage===true).length, retained:all.filter(c=>c.retained).length,
    next:Math.min(...all.map(c=>c.due))};
}

// The same checks protect restored backups and browser data after a refresh.
const integer=n=>Number.isSafeInteger(n) && n>=0 && n<=1e7;
const date=n=>integer(n) && n<200000;
const bool=n=>typeof n==='boolean';
const known=id=>typeof id==='string' && bank.has(id);
const types=['meaning','fill','teach','passage','recall'];
const records=rows=>Array.isArray(rows) && rows.length<=12 && rows.every(r=>
  known(r.id) && types.includes(r.type) && [r.pass,r.counted,r.guess,r.added].every(bool));
function checkState(s) {
  if (s.version!==1 || !['placement','practice'].includes(s.mode) ||
      !['Core','Mixed','Advanced'].includes(s.level) ||
      ![s.rounds,s.turns,s.introduced,s.checks,s.correctChecks].every(integer) ||
      !Array.isArray(s.saved) || !s.saved.every(known) || new Set(s.saved).size!==s.saved.length) return false;
  const cfg=s.settings;
  if (![0,2,4,8].includes(cfg.delay) || !bool(cfg.reading) || !bool(cfg.quotes) ||
      !(cfg.author==='' || words.some(w=>w.author===cfg.author))) return false;
  if (typeof s.cards!=='object' || Array.isArray(s.cards)) return false;
  for (const [id,c] of Object.entries(s.cards)) {
    if (!known(id) || ![c.first,c.due,c.lastDay,c.pauseUntil].every(date) ||
        c.due<c.lastDay || c.first>c.lastDay || !(c.checked===-1 || date(c.checked)) ||
        ![c.step,c.tries,c.streak,c.missed,c.sameMisses,c.glosses,c.readings].every(integer) ||
        ![c.retry,c.lastTurn].every(n=>integer(n)||n===-1) || c.step>=gaps.length ||
        ![c.remembered,c.retained,c.needsHelp].every(bool) ||
        ![c.passage,c.placement].every(n=>n===null||bool(n)) ||
        !Array.isArray(c.history) || c.history.length>5 || !c.history.every(bool)) return false;
  }
  if (s.active) {
    const a=s.active;
    if (s.summary!==null || !date(a.day) || !bool(a.shown) || !records(a.records) ||
      !Array.isArray(a.queue) || !a.queue.length || a.queue.length>12 ||
      !a.queue.every(t=>known(t.id) && types.includes(t.type) && [0,1].includes(t.variant) &&
        Array.isArray(t.order) && t.order.length===3 && t.order.every(n=>[0,1,2].includes(n)) &&
        new Set(t.order).size===3) ||
      (a.answer!==null && (![-1,0,1,2].includes(a.answer.choice) || !bool(a.answer.guess)))) return false;
  } else if (s.summary && (!['placement','round'].includes(s.summary.kind) || !records(s.summary.records) ||
      (s.summary.kind==='placement' && (![s.summary.core,s.summary.advanced].every(integer) || !bool(s.summary.skipped))))) return false;
  return true;
}
export function parseBackup(raw) {
  const s=JSON.parse(raw);
  if (!checkState(s)) throw new Error('Incompatible Word & Sense backup.');
  return s;
}
