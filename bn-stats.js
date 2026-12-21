(function visitorCounts(){
'use strict';
const el=id=>document.getElementById(id), key='bn:usage:v2', localKey=key+':local', cloudKey=key+':cloud';
const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'});
const dayAt=ms=>fmt.format(new Date(ms)), days=now=>Array.from({length:7},(_,i)=>dayAt(now-(6-i)*86400000));
const memory={}, idle=1800000;
let stored=true, link=null;
function read(k){
    try {return JSON.parse(localStorage.getItem(k)) || memory[k] || {};} catch { stored=false; return memory[k]||{}; }
}
function save(k,obj){
    memory[k]=obj;
    try {localStorage.setItem(k,JSON.stringify(obj));}catch{stored=false;}
}
const count=v=>Number.isSafeInteger(v)&&v>=0?v:0;
function summarize(data,list){
    let unique=0, visits=0, chat=0, air=0, available=false;
    list.forEach((date,i)=>{
        const item=data[date]; if(!item) return;
        available=true;
        // A returning browser counts once if its preceding visit falls before the window.
        for(let gap=0;gap<7;gap++) if(!gap||gap>i) unique+=count(item['gap'+gap]);
        visits+=count(item.visits); chat+=count(item.chat); air+=count(item.air);
    });
    return available?[unique,visits,chat,air]:null;
}
function row(target,name,numbers,daily){
    const tr=document.createElement('tr'); tr.className='border-t border-slate-100';
    const cells=numbers?(daily?numbers:[numbers[0],numbers[1],numbers[2]+numbers[3]]):Array(daily?4:3).fill('—');
    [name,...cells].forEach((val,i)=>{
        const item=document.createElement(i?'td':'th');
        item.className=i?'py-2 font-semibold text-[#073B4C]':'py-2 text-left font-medium text-slate-600';
        if(!i) item.scope='row';
        item.textContent=val.toLocaleString('tr-TR');
        tr.appendChild(item);
    });
    target.appendChild(tr);
}
function render(){
    const global=link?.ready && link.ack && link.data && !link.pending;
    const dates=days(Date.now()+(global?link.offset():0)), today=dates[6];
    const data=global?link.data:(read(localKey).data||{});
    el('usage-scope').textContent=global?'Firebase · Site geneli':stored?'Bu tarayıcı':'Bu sekme';
    el('usage-info').textContent=global?'Yalnızca Firebase’e ulaşan etkinlikler. Tekil sayısı tarayıcı bazındadır.':'Site geneli doğrulanamadı. Yalnızca buradaki etkinlikler gösteriliyor.';
    const totals=el('usage-totals'), detail=el('usage-days');
    totals.replaceChildren(); detail.replaceChildren();
    row(totals,'Bugün',summarize(data,[today]),false);
    row(totals,'Son 7 gün',summarize(data,dates),false);
    dates.reverse().forEach(d=>row(detail,d.slice(8)+'.'+d.slice(5,7),summarize(data,[d]),true));
}
function delta(state,now,kind){
    const list=days(now), date=list[6], diff=list.indexOf(state.lastDay);
    const add={};
    if(state.lastDay!==date) add['gap'+(diff<0?0:6-diff)]=1;
    if(!state.last || now-state.last>=idle || now<state.last-60000) add.visits=1;
    if(kind) add[kind]=1;
    return {date,add,list};
}
function saveLocal(kind){
    const now=Date.now(), state=read(localKey), {date,add,list}=delta(state,now,kind);
    const data=state.data||{}, item=data[date]||{};
    for(const k in add) item[k]=count(item[k])+1;
    data[date]=item;
    for(const k of Object.keys(data)) if(!list.includes(k)) delete data[k];
    save(localKey,{data,last:now,lastDay:date});
    render();
}
function offline(){
    const old=link; link=null; old?.unsub?.(); render();
}
async function saveRemote(session,kind){
    if(link!==session || !session.ready) return;
    const {sdk,root}=session, now=Date.now()+session.offset(), state=read(cloudKey);
    const {date,add}=delta(state,now,kind);
    try {
        if(Object.keys(add).length){
            session.pending=true;
            const updates=Object.fromEntries(Object.keys(add).map(k=>[k,sdk.increment(1)]));
            await sdk.update(sdk.child(root,date),updates);
            session.pending=false;
        }
        save(cloudKey,{last:now,lastDay:date});
        session.ack=true;
        if(link===session) render();
    } catch {if(link===session) offline();}
}
const queues={};
function serial(k,fn){
    if(navigator.locks?.request) return navigator.locks.request(k,fn);
    return queues[k]=(queues[k]||Promise.resolve()).then(fn,fn);
}
function observe(s){
    s.unsub?.();
    const {sdk,root}=s, dates=days(Date.now()+s.offset());
    s.day=dates[6]; s.ready=false; s.ack=false;
    const q=sdk.query(root,sdk.orderByKey(),sdk.startAt(dates[0]),sdk.endAt(dates[6]));
    s.unsub=sdk.onValue(q,snap=>{
        if(link!==s) return;
        const first=!s.ready;
        s.data=snap.val()||{}; s.ready=true;
        if(first && !document.hidden) serial(cloudKey,()=>saveRemote(s,''));
        if(!s.pending) render();
    },()=>{if(link===s) offline();});
}
function connect(sdk,db,offset){
    offline();
    try {
        const root=sdk.ref(db,'artifacts/default-app-id/public/data/bn_usage_v2');
        link={sdk,root,offset};
        observe(link);
    }catch{offline();}
}
function record(kind=''){
    if(document.hidden && !kind) return;
    serial(localKey,()=>saveLocal(kind));
    const s=link;
    if(!s)return;
    if(dayAt(Date.now()+s.offset())!==s.day) { observe(s); if(!kind)return; }
    if(s.ready) serial(cloudKey,()=>saveRemote(s,kind));
}
window.bnStats={connect,offline};
window.addEventListener('storage',e=>{if(e.key===localKey)render();});
document.addEventListener('visibilitychange',()=>record());
el('chat-form').addEventListener('submit',()=>{if(el('chat-input').value.trim())record('chat');});
el('btn-refresh-waqi').addEventListener('click',()=>record('air'));
record();
setInterval(()=>record(),45000);
})();
