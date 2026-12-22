(function simulator(){
'use strict';
// Wokwi experimental MicroPython message protocol. No access to station listeners.
const el=id=>document.getElementById(id), run=el('wokwi-run'), info=el('wokwi-status'),
      box=el('wokwi-frame'), log=el('wokwi-serial'), files=el('wokwi-files');
const origin='https://wokwi.com', names=['main.py','diagram.json'];
async function source(name){
    const res=await fetch('./wokwi/'+name+'?v=3',{credentials:'omit'});
    if(!res.ok)throw Error('Missing file');
    const text=await res.text();
    if(name==='diagram.json'&&!JSON.parse(text).parts?.length)throw Error('Missing circuit');
    if(name==='main.py'&&!text.startsWith('# BIYO-NEFES'))throw Error('Missing script');
    return name==='diagram.json'&&window.bnWokwiScenario?window.bnWokwiScenario.configureDiagram(text):text;
}
names.forEach((name,i)=>{
    const b=el('wokwi-copy-'+i);
    b.addEventListener('click',async()=>{
        try{await navigator.clipboard.writeText(await source(name));b.textContent='Kopyalandı ✓';}
        catch{b.textContent='Dosya bağlantısından kopyalayın';}
        setTimeout(()=>b.textContent=name+' kopyala',3000);
    });
});
let session;
function stop(note,fail=false){
    const old=session;
    session=null;
    if(old){clearTimeout(old.watch);old.port?.close();old.reject?.(Error('Closed'));}
    box.replaceChildren();log.hidden=true;log.textContent='';
    run.textContent=fail?'↻ Tekrar dene':'▶ Wokwi’yi başlat';
    info.textContent=note;
    window.bnWokwiScenario?.onState(fail?'failed':'stopped');
    if(fail) files.open=true;
}
function failed(s){
    if(s===session)stop('Wokwi bu sayfada başlatılamadı. Devre dosyalarını aşağıdan açabilirsiniz. Sanal sensörler yukarıda çalışmaya devam eder.',true);
}
function send(s,command,params={}){
    return new Promise((resolve,reject)=>{
        if(s!==session){reject(Error('Closed'));return;}
        s.id=String(s.seq++);s.resolve=resolve;s.reject=reject;
        s.port.postMessage({type:'command',command,params,id:s.id});
    });
}
async function handle(s,msg){
    if(s!==session||!msg)return;
    if(msg.type==='hello'&&!s.started){
        s.started=true;
        info.textContent='Wokwi bağlandı. Devre ve MicroPython kodu yükleniyor.';
        try{
            const payloads=await Promise.all(names.map(source));
            await send(s,'serial-monitor:listen');
            for(const [i,name] of names.entries())await send(s,'file:upload',{name,text:payloads[i]});
            await send(s,'sim:start',{firmware:'main.py',elf:'main.py'});
            if(s!==session)return;
            clearTimeout(s.watch);
            info.textContent='Sanal ESP32 çalışıyor • Wokwi seri monitörü • Ham ADC değerleri';
            log.hidden=false;
        }catch{failed(s);}
    }else if(msg.type==='response'&&s.resolve&&String(msg.id)===s.id){
        const done=msg.error?s.reject:s.resolve;s.resolve=s.reject=null;done(msg.result);
    }else if(msg.type==='event'&&msg.event==='serial-monitor:data'&&msg.payload?.bytes){
        const chunk=s.decoder.decode(new Uint8Array(msg.payload.bytes),{stream:true});
        log.textContent=(log.textContent+chunk).slice(-3000);
        log.scrollTop=log.scrollHeight;
        // Bounded line parser; no data is sent to Firestore or production ESP32 cards.
        s.tail=(s.tail+chunk).slice(-8192);
        const rows=s.tail.split(/\r?\n/);s.tail=rows.pop()||'';
        for(const row of rows){
            if(!row.startsWith('BN_WOKWI_1 '))continue;
            try{window.bnWokwiScenario?.onSample(JSON.parse(row.slice(11)));}catch{}
        }
    }
}
window.addEventListener('message',e=>{
    const s=session;
    if(!s||s.port||e.origin!==origin||e.source!==s.frame.contentWindow)return;
    const port=e.data?.port||e.ports?.[0];
    if(!port||typeof port.postMessage!=='function')return;
    s.port=port;
    port.onmessage=e=>handle(s,e.data);
    port.start();
});
function launch(){
    window.bnWokwiScenario?.onState('starting');
    const frame=document.createElement('iframe');
    const s=session={frame,seq:0,decoder:new TextDecoder(),tail:''};
    frame.title='BİYO-NEFES Wokwi ESP32 simülasyonu';
    frame.width='100%';frame.height='430';frame.style.borderRadius='0.9rem';
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.src=origin+'/experimental/embed';
    frame.addEventListener('error',()=>failed(s));
    s.watch=setTimeout(()=>failed(s),22000);
    run.textContent='■ Durdur';
    info.textContent='Wokwi’nin gömülü simülatörü açılıyor…';
    box.replaceChildren(frame);
}
run.addEventListener('click',()=>{if(session){stop('Sanal devre durduruldu.');return;}launch();});
window.bnWokwiControls=Object.freeze({applyScenario(){if(session)stop('Sanal devre yeniden başlatılıyor.');launch();}});
window.addEventListener('pagehide',()=>{if(session)stop('Sanal devre durduruldu.');});
})();
