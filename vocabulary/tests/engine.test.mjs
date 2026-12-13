import test from 'node:test';
import assert from 'node:assert/strict';
import {words} from '../words.js';
import {advance,bank,choices,current,dueIds,fresh,gaps,parseBackup,rejoin,select,skip,start,stats,today,total} from '../engine.js';
const day=21154;
function round(s,now=day,choose=()=>0) {
  let i=0;
  while(current(s)){
    const t=current(s);
    if (t.type!=='teach') select(s,choose(t,i));
    advance(s,now);
    assert.ok(++i<16);
  }
}
function placed(){
  const s=rejoin(fresh(),day);round(s);return s;
}
test('40 sourced entries and 12 placement prompts with two bands',()=>{
  assert.equal(bank.size,40);
  for (const band of ['Core','Advanced']) assert.equal(words.filter(w=>w.diagnostic&&w.band===band).length,6);
  for(const w of words){
    assert.ok(w.quotation.toLowerCase().includes(w.form.toLowerCase()));
    assert.ok(w.context.includes(w.word));
    assert.equal(w.example.split('___').length,2);
    assert.ok(w.first_line<=w.last_line && w.ebook>0);
    for (const group of [...w.meanings,w.fill,w.answers]){
      assert.equal(group.length,3);
      assert.equal(new Set(group).size,3);
    }
  }
});
test('an admitted guess is excluded and placement alone cannot certify learning',()=>{
  const s=rejoin(fresh(),day);
  for(let i=0;i<12;i++){
    select(s,0);s.active.answer.guess=i<2;
    const saved=parseBackup(JSON.stringify(s));
    assert.deepEqual(saved,s);
    advance(s,day);
  }
  assert.equal(s.summary.core,4);assert.equal(s.summary.advanced,6);
  assert.equal(s.level,'Mixed');assert.equal(stats(s,day).remembered,0);
  assert.equal(placed().level,'Advanced');
  const core=rejoin(fresh(),day);round(core,day,()=>-1);assert.equal(core.level,'Core');
});
test('due reviews, independent contexts and retention use actual elapsed days',()=>{
  let s=placed(), now=day;
  const id=words[0].id, c=s.cards[id];
  for(const [step,gap] of gaps.entries()){
    now+=gap;
    assert.ok(dueIds(s,now).includes(id));
    start(s,now);
    const t=s.active.queue.find(q=>q.id===id);
    if (step===1) assert.equal(t.type,'recall');
    if (step===2) assert.equal(t.type,'passage');
    if(step>2) assert.notEqual(t.type,'passage');
    assert.ok(t);
    round(s,now);
    while(dueIds(s,now).length){start(s,now);round(s,now);}
    assert.equal(c.remembered,step>=2);
    assert.equal(c.retained,step>=4);
    assert.equal(c.due,now+gaps[Math.min(step+1,gaps.length-1)]);
    assert.doesNotThrow(()=>parseBackup(JSON.stringify(s)));
  }
  now=c.due+20;
  while(c.due<=now){start(s,now);round(s,now,t=>t.id===id?-1:0);}
  assert.equal(c.retained,false);assert.equal(c.remembered,false);
  assert.equal(c.due,now+1);
});
test('same-day rounds cover the deck and cannot advance the dates',()=>{
  const s=placed();
  for(let n=0;n<27;n++){
    assert.ok(start(s,day));assert.equal(total(s),8);
    assert.ok(s.active.queue.filter(t=>t.type==='teach').length<=2);
    round(s,day);
  }
  assert.equal(stats(s,day).seen,40);
  assert.ok(Object.values(s.cards).every(c=>c.due===day+1 && c.step===0));
  assert.equal(stats(s,day+1).due,40);
  start(s,day+1);
  assert.ok(!s.active.queue.some(t=>t.type==='teach'));
});
test('skipping placement and disabling reading is playable',()=>{
  const s=rejoin(fresh(),day);skip(s);s.settings.reading=false;
  for(let n=0;n<25;n++){
    start(s,day);
    assert.ok(current(s));
    round(s,day);
  }
  assert.equal(stats(s,day).seen,35);
  s.settings.reading=true;
  for(let n=0;n<3;++n){start(s,day);round(s,day);}
  assert.equal(stats(s,day).seen,40);
});
test('teaching and repair are separated by intervening practice',()=>{
  const s=placed();start(s,day);
  while(current(s).type==='teach') advance(s,day);
  const failed=current(s).id;
  select(s,-1);advance(s,day);
  assert.ok(s.active.queue.findIndex(q=>q.id===failed)>=3);
  round(s,day,t=>t.id===failed?-1:0);
  assert.equal(s.summary.records.filter(r=>r.id===failed).length,2);
  assert.equal(s.summary.records.filter(r=>r.added).length,2);
  start(s,day);assert.ok(s.active.queue.every(q=>q.id!==failed));
});
test('new days, invalid backups and restart midway through a review',()=>{
  assert.equal(today(new Date(2026,2,9))-today(new Date(2026,2,8)),1);
  assert.throws(()=>parseBackup('{}'));
  const s=placed();start(s,day+1);select(s,0);
  assert.deepEqual(rejoin(parseBackup(JSON.stringify(s)),day+1),s);
  const c=s.cards[current(s).id];rejoin(s,day+2);assert.equal(c.step,1);
  const t=current(s);
  assert.equal(choices(t).length,3);
  t.id='<foo>';assert.throws(()=>parseBackup(JSON.stringify(s)));
});
test('wrong answers never cause an inescapable series of immediate retries',()=>{
  const s=placed();
  for(let i=0;i<80;++i){if (!start(s,day)) break;round(s,day,()=>1);}
  assert.equal(stats(s,day).seen,40);
  assert.equal(stats(s,day).remembered,0);
  assert.ok(start(s,day+1));
});
test('a missed reading check gets an independent passage and can recover',()=>{
  const s=placed(), id=words[0].id, c=s.cards[id];
  start(s,day+8);
  assert.equal(current(s).type,'passage');
  const first=choices(current(s));
  round(s,day+8,t=>t.id===id?-1:0);
  assert.equal(c.passage,false);
  while(!c.passage) {
    start(s,day+16);
    const t=s.active.queue.find(v=>v.id===id);
    if(t){assert.equal(t.variant,1);assert.notDeepEqual(choices(t),first);}
    round(s,day+16);
    assert.ok(s.rounds<10);
  }
  assert.equal(c.readings,2);
  for(const w of words){
    assert.ok(w.second.context.includes(w.word));
    assert.notEqual(w.second.context,w.context);
    assert.equal(new Set(w.second.answers).size,3);
  }
});
