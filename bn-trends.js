(function mountGraphs(){
'use strict';
const el=id=>document.getElementById(id), fmt=v=>Number.isFinite(v)?v.toLocaleString('tr-TR',{maximumFractionDigits:2}):'—';
const schema=[['co2Chart',['co2','mq']],['tdsChart',['tds']],['lightChart',['lux']],['tempHumidityChart',['temp','hum']]];
const colors={co2:'#059e7d',mq:'#118AB2',tds:'#EF476F',lux:'#bc8000',temp:'#FF6B6B',hum:'#118AB2'};
const titles={co2:'CO₂ kanalı',mq:'MQ-135',tds:'TDS (ppm)',lux:'Işık kanalı',temp:'Sıcaklık (°C)',hum:'Nem (%)'};
function simpleChart(canvas,datasets,labels){
    if(!canvas.getContext)return false;
    const ctx=canvas.getContext('2d');
    if(!ctx)return false;
    const w=Math.max(225,canvas.parentElement.clientWidth),h=canvas.parentElement.clientHeight||240;
    canvas.width=w*2;canvas.height=h*2;canvas.style.width='100%';canvas.style.height='100%';ctx.scale(2,2);
    const left=48,right=w-(datasets.length>1?46:16),top=47,bottom=h-29;
    ctx.font='11px system-ui';
    ctx.lineWidth=1;ctx.strokeStyle='#e2e8f0';
    for(let i=0;i<=4;i++){
        const y=top+(bottom-top)*i/4;
        ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();
    }
    ctx.fillStyle='#475569';ctx.textAlign='left';ctx.fillText(labels[0],left-6,h-7);
    if(labels.length>1){ctx.textAlign='right';ctx.fillText(labels.at(-1),right+5,h-7);}
    datasets.forEach(({data,label,borderColor},index)=>{
        const numbers=data.filter(Number.isFinite);
        let min=Math.min(...numbers),max=Math.max(...numbers);
        if(max===min){max++;min--;}
        ctx.fillStyle=ctx.strokeStyle=borderColor;ctx.textAlign=index?'right':'left';
        ctx.fillText(label,index?w-6:6,19);
        ctx.textAlign=index?'left':'right';
        for(let i=0;i<=4;i++){
            const n=max-(max-min)*i/4;
            ctx.fillText(n.toLocaleString('tr-TR',{maximumFractionDigits:1}),index?right+3:left-3,top+(bottom-top)*i/4+3,42);
        }
        let prev=null;ctx.lineWidth=2;
        data.forEach((v,i)=>{
            if(!Number.isFinite(v)){prev=null;return;}
            const x=data.length===1?(left+right)/2:left+(right-left)*i/(data.length-1), y=bottom-(bottom-top)*(v-min)/(max-min);
            if(prev){ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(x,y);ctx.stroke();}
            ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();prev=[x,y];
        });
    });
    return true;
}
function plots(prefix){
    const instances={};
    return rows=>{
        for(const [name,fields] of schema){
            const id=prefix+name, note=el(id+'-note'), canvas=el(id);
            const series=fields.filter(k=>rows.some(r=>Number.isFinite(r[k])));
            if(!series.length){
                instances[id]?.destroy(); delete instances[id];
                if(canvas.getContext)canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);
                note.hidden=false;
                note.textContent=rows.length?'Bu kanal için ölçüm bulunmuyor.':'Sensör verisi bekleniyor.';
                continue;
            }
            const labels=rows.map(r=>r.ts.split(' ').pop());
            const datasets=series.map((k,i)=>({
                label:prefix&&k==='co2'?'Gaz indeksi':prefix&&k==='lux'?'Bağıl ışık':titles[k],
                data:rows.map(r=>r[k]??null), yAxisID:i?'right':'y',
                borderColor:colors[k],backgroundColor:colors[k]+'1a',borderWidth:2,
                fill:series.length===1,pointRadius:rows.length===1?4:2,tension:0.12,spanGaps:false
            }));
            const scales={x:{ticks:{maxTicksLimit:6,maxRotation:35}},y:{position:'left',ticks:{maxTicksLimit:6}}};
            if(series.length>1)scales.right={position:'right',grid:{drawOnChartArea:false},ticks:{maxTicksLimit:6}};
            try {
                note.hidden=true;
                if(instances[id]){
                    const chart=instances[id];
                    chart.data={labels,datasets}; chart.options.scales=scales; chart.update('none');
                }else{
                    instances[id]=new Chart(canvas,{type:'line',data:{labels,datasets},
                        options:{responsive:true,maintainAspectRatio:false,animation:false,scales,
                            interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{boxWidth:14}}}}});
                }
            }catch{
                if(simpleChart(canvas,datasets,labels)){note.hidden=true;continue;}
                note.hidden=false; note.textContent='Grafik kitaplığı açılamadı. Değerleri CSV dosyasından inceleyebilirsiniz.';
            }
        }
    };
}
function csv(rows,source,file,lab){
    if(!rows.length) return;
    const cols=lab?['co2','tds','lux','temp','hum']:['co2','mq','tds','lux','temp','hum'];
    const header=cols.map(k=>lab&&k==='co2'?'Gaz indeksi':lab&&k==='lux'?'Bağıl ışık':titles[k]);
    const lines=[['Kaynak','Zaman',...header],...rows.map(r=>[source,r.ts,...cols.map(k=>r[k]??'')])];
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    a.download='BIYO_NEFES_'+file+'.csv';
    document.body.appendChild(a); a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function startReal(){
    const plot=plots(''), getTime=new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    
    const channels={co2:'co2',mq:'mq135_value',lux:'light_value',tds:'tds_value',temp:'temperature',hum:'humidity'};
    const kpis={co2:'co2',mq:'mq',lux:'light',tds:'tds',temp:'temp',hum:'humidity'};
    const units={tds:' ppm',temp:' °C',hum:' %'};
    const btn=el('download-csv-button');
    const originNames={current:'Anlık kayıt',history:'Geçmiş'};
    let current=[], history=[], rows=[], reason='Firebase bağlantısı kontrol ediliyor.',latest=null;
    let server={},issues={};
    function timestamp(t){
        if(t?.toMillis) return t.toMillis();
        if(t?.toDate) return t.toDate().getTime();
        if(Number.isFinite(t?.seconds))return t.seconds*1000+Math.floor((t.nanoseconds||0)/1e6);
        if(typeof t==='string'){
            const tr=t.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})[ ,T]+(\d{2}:\d{2}:\d{2})$/);
            if(tr) return Date.parse(tr[3]+'-'+tr[2]+'-'+tr[1]+'T'+tr[4]+'+03:00');
            if(/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(t)){
                const s=t.trim().replace(' ','T');
                return Date.parse(s+(/(Z|[+-]\d\d:?\d\d)$/i.test(s)?'':'+03:00'));
            }
            if(!/^\d{10,13}$/.test(t))return NaN;
            t=Number(t);
        }
        return Number.isFinite(t)?(t<1e11?t*1000:t):NaN;
    }
    function normalize(doc,source){
        const ms=timestamp(doc?.timestamp);
        if(!Number.isFinite(ms)||ms<946684800000||ms>Date.now()+60000)return null;
        const r={ms,ts:getTime.format(new Date(ms)),source};
        let has=false;
        for(const [key,field] of Object.entries(channels)){
            const v=doc[field];
            const n=typeof v==='number'?v:typeof v==='string'&&v.trim()?Number(v.trim().replace(',','.')):NaN;
            r[key]=Number.isFinite(n)?n:null;
            if(r[key]!==null)has=true;
        }
        return has?r:null;
    }
    function isFresh(){
        if(!latest||navigator.onLine===false)return false;
        const age=Date.now()-latest.ms;
        return !!(server[latest.source]&&age>=0&&age<=120000);
    }
    function state(){
        if(!latest)return reason||'ESP32’den zaman damgalı ölçüm bekleniyor.';
        return (isFresh()?'Canlı ESP32 • ':'Son kayıt • Canlı akış doğrulanmadı • ')+latest.ts+' (TSİ)';
    }
    function updateStatus(){
        const msg=state(), status=el('esp-status');
        if(status.textContent!==msg)status.textContent=msg;
        if(typeof window.bnMapSensor==='function')window.bnMapSensor(latest?.co2, latest?.ts, isFresh());
        el('fb-conn-status').textContent=msg;
        el('esp-detail').textContent=['Yalnızca ESP32 • '+rows.length+' / 10 kayıt',...Object.values(issues)].join(' · ');
    }
    function draw(){
        const ordered=new Map();
        for(const r of [...history,...current]){
            const a=ordered.get(r.ms);
            if(a){
                const main=(!server[r.source]&&server[a.source])?a:r;
                const other=main===a?r:a;
                const merged={...main};
                if(server[main.source]===server[other.source]){
                    for(const k in channels)merged[k]=main[k]??other[k];
                }
                ordered.set(r.ms,merged);
            }else ordered.set(r.ms,r);
        }
        rows=[...ordered.values()].sort((a,b)=>a.ms-b.ms).slice(-10);
        latest=rows.at(-1);
        for(const [k,id] of Object.entries(kpis)){
            const v=latest?.[k];
            el('kpi-'+id).textContent=Number.isFinite(v)?fmt(v)+(units[k]||''):'—';
        }
        btn.disabled=!rows.length;
        const avg=Object.keys(channels).map(k=>{
            const vals=rows.map(r=>r[k]).filter(Number.isFinite);
            return vals.length?titles[k]+' '+fmt(vals.reduce((a,b)=>a+b,0)/vals.length):'';
        }).filter(Boolean);
        el('efficiency-analysis').textContent=latest?'Gösterilen kayıtların kanal ortalamaları • '+avg.join('  ·  '):'Özet için zaman damgalı ölçüm bekleniyor.';
        updateStatus(); plot(rows);
    }
    function accept(which,docs,confirmed){
        const entries=docs.map(d=>normalize(d,which)).filter(Boolean);
        server[which]=confirmed;
        delete issues[which];reason='';
        if(!confirmed)issues[which]=originNames[which]+' için sunucu yanıtı bekleniyor';
        else if(docs.length&&!entries.length) issues[which]=originNames[which]+' için geçerli zaman damgası veya ölçüm yok';
        if(which==='history')history=entries;
        else if(!entries.length)current=[];
        else current=[...new Map([...current,...entries].map(r=>[r.ms,r])).values()].sort((a,b)=>a.ms-b.ms).slice(-10);
        draw();
    }
    function error(which,code){
        server[which]=false;
        issues[which]=originNames[which]+(code==='permission-denied'?' okuma izni yok':' bağlantısı kesildi');
        if(!latest)reason='Firebase verisi alınamadı.';
        updateStatus();
    }
    function reset(msg){
        current=[];history=[];server={};issues={};reason=msg;draw();
    }
    btn.addEventListener('click',()=>csv(rows,'Firestore ESP32','ESP32',false));
    window.addEventListener('offline',()=>{server.current=false;server.history=false;updateStatus();});
    setInterval(updateStatus,10000);
    setTimeout(()=>{if(!latest&&reason==='Firebase bağlantısı kontrol ediliyor.')reset('Firebase bağlantısı henüz doğrulanamadı.');},12000);
    draw();
    return {accept,error,reset,reply(){
        if(!latest)return state()+' Laboratuvar kayıtlarını ayrı bölümde inceleyebilirsiniz.';
        return state()+'. '+Object.keys(channels).filter(k=>latest[k]!=null).map(k=>titles[k]+' '+fmt(latest[k])).join(' · ')+'.';
    }};
}
window.bnTrends=startReal();
function startLab(archive){
    const plot=plots('lab-'), range=el('lab-range'), play=el('lab-play'), reset=el('lab-reset');
    const settings=['co2','tds','lux','temp','hum'];
    let mode='C', timer=null, seen=[], step=0;
    function output(){
        const sim=mode==='S';
        el('lab-time').textContent=sim?'Sanal örnek '+step:seen.length+' / '+archive[mode].length+'  ·  '+seen.at(-1).ts.split(' ')[1];
        plot(seen);
    }
    function sample(){
        const r={ts:'#'+(++step)};
        settings.forEach((k,i)=>{
            r[k]=Number(el('sim-'+i).value);
            el('sim-value-'+i).textContent=fmt(r[k]);
        });
        seen.push(r);seen=seen.slice(-90);output();
    }
    function seek(index){
        range.value=String(index);
        seen=archive[mode].slice(0,index);output();
    }
    function pause(){
        clearInterval(timer);timer=null;
        play.textContent=mode==='S'?'▶ Örneklemeyi başlat':'▶ Kaydı oynat';
    }
    function select(m){
        mode=m;pause();seen=[];step=0;
        const sim=m==='S';
        for(const key of ['B','C','S'])el('btn-reg-'+key.toLowerCase()).setAttribute('aria-pressed',String(m===key));
        el('bn-sim-panel').hidden=!sim;range.hidden=sim;
        el('lab-label').textContent=sim?'Simülasyon • Sanal değerler':'Arşiv • 15.07.2025 • Rejim '+m;
        el('lab-caption').textContent=sim?'Kaydırıcıları değiştirerek örnek ekleyin. Otomatik örnekleme saniyede bir çalışır. Grafiklerde son 90 sanal örnek görünür.':
            'Arşivdeki gaz indeksi ve bağıl ışık ham kanal değerleridir. Oynatma hızlandırılmıştır. '+(m==='B'?'73 kayıttan gaz indeksi 40–40.000 aralığındaki 63 kayıt gösterilir.':'Oturumdaki 95 kaydın tamamı kullanılabilir.');
        reset.textContent=sim?'Sıfırla':'Başa al';
        if(sim)sample();
        else {range.max=String(archive[m].length);seek(archive[m].length);}
    }
    for(const m of ['B','C','S'])el('btn-reg-'+m.toLowerCase()).addEventListener('click',()=>select(m));
    range.addEventListener('input',()=>{pause();seek(Number(range.value));});
    settings.forEach((k,i)=>el('sim-'+i).addEventListener('input',()=>{if(mode==='S')sample();}));
    play.addEventListener('click',()=>{
        if(timer){pause();return;}
        play.textContent='Ⅱ Duraklat';
        if(mode==='S'){timer=setInterval(sample,1000);return;}
        if(seen.length>=archive[mode].length)seek(1);
        timer=setInterval(()=>{
            seek(seen.length+1);
            if(seen.length>=archive[mode].length)pause();
        },350);
    });
    reset.addEventListener('click',()=>{
        pause();
        if(mode==='S'){settings.forEach((k,i)=>{const slider=el('sim-'+i);slider.value=slider.defaultValue;});select('S');}
        else seek(1);
    });
    el('lab-csv').addEventListener('click',()=>csv(seen,mode==='S'?'Sanal sensör':'Arşiv '+mode,'LAB_'+mode,true));
    select('C');
}
startLab({"B":[{"ts":"15.07.2025 12:22:13","co2":36753.84,"lux":334.31,"temp":24.3,"hum":49.5,"tds":128},{"ts":"15.07.2025 12:22:29","co2":28556.57,"lux":337.97,"temp":24,"hum":50.4,"tds":237},{"ts":"15.07.2025 12:22:44","co2":22848.08,"lux":264.96,"temp":23.9,"hum":50,"tds":494},{"ts":"15.07.2025 12:23:00","co2":9879.58,"lux":266.42,"temp":23.1,"hum":49.8,"tds":443},{"ts":"15.07.2025 12:23:16","co2":17818.25,"lux":317.95,"temp":24.7,"hum":51.8,"tds":419},{"ts":"15.07.2025 12:23:31","co2":18028.58,"lux":275.46,"temp":24.6,"hum":50.6,"tds":297},{"ts":"15.07.2025 12:23:47","co2":17734.64,"lux":1000,"temp":24.2,"hum":51.9,"tds":246},{"ts":"15.07.2025 12:24:02","co2":16123.15,"lux":343.59,"temp":23.8,"hum":48.7,"tds":234},{"ts":"15.07.2025 12:24:18","co2":6589.56,"lux":406.59,"temp":24.7,"hum":50.9,"tds":239},{"ts":"15.07.2025 12:24:33","co2":13126.2,"lux":430.04,"temp":23.5,"hum":49.2,"tds":118},{"ts":"15.07.2025 12:24:48","co2":13159.68,"lux":452.01,"temp":23.7,"hum":48,"tds":284},{"ts":"15.07.2025 12:25:04","co2":12761.86,"lux":391.7,"temp":24.4,"hum":48,"tds":353},{"ts":"15.07.2025 12:25:19","co2":11804.98,"lux":445.67,"temp":24.2,"hum":51.7,"tds":498},{"ts":"15.07.2025 12:25:35","co2":10812.32,"lux":438.34,"temp":23.5,"hum":48.4,"tds":153},{"ts":"15.07.2025 12:25:51","co2":10494.89,"lux":446.89,"temp":24.8,"hum":48.1,"tds":332},{"ts":"15.07.2025 12:26:06","co2":2197.68,"lux":410.74,"temp":23.6,"hum":49.2,"tds":191},{"ts":"15.07.2025 12:26:22","co2":8952.69,"lux":303.54,"temp":23.8,"hum":50.5,"tds":390},{"ts":"15.07.2025 12:26:37","co2":9081.29,"lux":444.44,"temp":23.5,"hum":48,"tds":270},{"ts":"15.07.2025 12:26:53","co2":8401.56,"lux":441.76,"temp":23.9,"hum":51.3,"tds":334},{"ts":"15.07.2025 12:27:08","co2":8450.68,"lux":475.95,"temp":23.6,"hum":50.2,"tds":381},{"ts":"15.07.2025 12:27:24","co2":7368.8,"lux":324.05,"temp":24.5,"hum":50.7,"tds":259},{"ts":"15.07.2025 12:27:39","co2":7346.37,"lux":333.58,"temp":23.6,"hum":50,"tds":462},{"ts":"15.07.2025 12:27:54","co2":23722.02,"lux":350.67,"temp":23.2,"hum":49.4,"tds":417},{"ts":"15.07.2025 12:28:25","co2":2634.28,"lux":332.6,"temp":24.4,"hum":51.8,"tds":361},{"ts":"15.07.2025 12:28:41","co2":12469.21,"lux":305.49,"temp":23.2,"hum":49.7,"tds":462},{"ts":"15.07.2025 12:29:12","co2":93.46,"lux":477.17,"temp":23.7,"hum":48.1,"tds":489},{"ts":"15.07.2025 12:29:27","co2":9662.17,"lux":409.77,"temp":23.2,"hum":50.8,"tds":103},{"ts":"15.07.2025 12:30:29","co2":10783.19,"lux":229.06,"temp":23.2,"hum":51.5,"tds":189},{"ts":"15.07.2025 12:31:07","co2":8231.14,"lux":355.07,"temp":24.7,"hum":48.4,"tds":271},{"ts":"15.07.2025 12:31:22","co2":6842.94,"lux":50.55,"temp":23.6,"hum":49.4,"tds":231},{"ts":"15.07.2025 12:32:25","co2":7257.11,"lux":337.97,"temp":24.5,"hum":51.7,"tds":422},{"ts":"15.07.2025 12:32:40","co2":10212.01,"lux":219.29,"temp":23.1,"hum":48.5,"tds":439},{"ts":"15.07.2025 12:32:56","co2":7346.37,"lux":1000,"temp":24.6,"hum":50.2,"tds":121},{"ts":"15.07.2025 12:33:11","co2":8015.48,"lux":596.34,"temp":24.1,"hum":50.3,"tds":328},{"ts":"15.07.2025 12:33:27","co2":6928.8,"lux":326.25,"temp":24.6,"hum":50.4,"tds":451},{"ts":"15.07.2025 12:33:42","co2":6842.94,"lux":296.95,"temp":23.9,"hum":48.3,"tds":253},{"ts":"15.07.2025 12:33:58","co2":5924.58,"lux":402.2,"temp":23.4,"hum":51.2,"tds":392},{"ts":"15.07.2025 12:34:13","co2":5072.33,"lux":452.26,"temp":24.9,"hum":49.6,"tds":137},{"ts":"15.07.2025 12:34:29","co2":5268.45,"lux":433.46,"temp":24.9,"hum":48.5,"tds":216},{"ts":"15.07.2025 12:34:45","co2":4812.44,"lux":394.38,"temp":24.1,"hum":48.9,"tds":216},{"ts":"15.07.2025 12:35:00","co2":4318.19,"lux":348.96,"temp":23.6,"hum":51.9,"tds":291},{"ts":"15.07.2025 12:35:49","co2":4007.06,"lux":452.99,"temp":23.9,"hum":49.1,"tds":123},{"ts":"15.07.2025 12:36:05","co2":3538.73,"lux":620.51,"temp":23.4,"hum":51.2,"tds":332},{"ts":"15.07.2025 12:36:20","co2":3710.17,"lux":603.91,"temp":24.7,"hum":50.3,"tds":389},{"ts":"15.07.2025 12:36:36","co2":3399.62,"lux":798.29,"temp":23.6,"hum":51.4,"tds":214},{"ts":"15.07.2025 12:36:51","co2":3652.47,"lux":754.82,"temp":24.7,"hum":49.6,"tds":135},{"ts":"15.07.2025 12:37:06","co2":3710.17,"lux":761.66,"temp":23.9,"hum":50.5,"tds":402},{"ts":"15.07.2025 12:37:22","co2":3524.66,"lux":763.13,"temp":24.4,"hum":51.7,"tds":124},{"ts":"15.07.2025 12:37:37","co2":3524.66,"lux":760.44,"temp":24.9,"hum":50,"tds":170},{"ts":"15.07.2025 12:37:53","co2":3344.92,"lux":756.53,"temp":24.2,"hum":50.5,"tds":267},{"ts":"15.07.2025 12:38:08","co2":3358.54,"lux":757.75,"temp":23,"hum":50,"tds":407},{"ts":"15.07.2025 12:38:24","co2":3304.25,"lux":756.78,"temp":24,"hum":48.8,"tds":244},{"ts":"15.07.2025 12:38:39","co2":2951.61,"lux":762.39,"temp":23.7,"hum":49.7,"tds":121},{"ts":"15.07.2025 12:38:55","co2":2176.53,"lux":756.04,"temp":23,"hum":49.1,"tds":289},{"ts":"15.07.2025 12:39:11","co2":2717.61,"lux":767.28,"temp":24,"hum":50.4,"tds":457},{"ts":"15.07.2025 12:39:26","co2":2218.95,"lux":764.59,"temp":24.9,"hum":48.1,"tds":478},{"ts":"15.07.2025 12:39:41","co2":2155.49,"lux":758.97,"temp":23.3,"hum":50.7,"tds":169},{"ts":"15.07.2025 12:39:57","co2":2506.43,"lux":753.85,"temp":24.8,"hum":51.9,"tds":493},{"ts":"15.07.2025 12:40:12","co2":2327.1,"lux":762.64,"temp":23.8,"hum":48.5,"tds":153},{"ts":"15.07.2025 12:40:28","co2":2272.65,"lux":757.02,"temp":23.3,"hum":48.5,"tds":291},{"ts":"15.07.2025 12:40:44","co2":2283.48,"lux":751.16,"temp":24.1,"hum":51.7,"tds":139},{"ts":"15.07.2025 12:40:59","co2":2176.53,"lux":762.39,"temp":24.7,"hum":48.9,"tds":479},{"ts":"15.07.2025 12:41:15","co2":2103.43,"lux":697.92,"temp":24.4,"hum":51.3,"tds":197}],"C":[{"ts":"15.07.2025 20:52:59","co2":78,"lux":77.66,"temp":23.1,"hum":49.4,"tds":357},{"ts":"15.07.2025 20:53:15","co2":76.16,"lux":93.28,"temp":23.2,"hum":51.8,"tds":291},{"ts":"15.07.2025 20:53:30","co2":180.02,"lux":74.24,"temp":24.6,"hum":48.3,"tds":250},{"ts":"15.07.2025 20:53:46","co2":174.48,"lux":89.62,"temp":24.6,"hum":48,"tds":420},{"ts":"15.07.2025 20:54:01","co2":188.49,"lux":198.29,"temp":24.4,"hum":50.3,"tds":470},{"ts":"15.07.2025 20:54:17","co2":177.24,"lux":85.23,"temp":23,"hum":48.7,"tds":107},{"ts":"15.07.2025 20:54:32","co2":188.49,"lux":183.39,"temp":23.3,"hum":50.6,"tds":184},{"ts":"15.07.2025 20:54:47","co2":191.36,"lux":171.18,"temp":23.1,"hum":49.4,"tds":445},{"ts":"15.07.2025 20:55:03","co2":194.25,"lux":166.3,"temp":24,"hum":49.1,"tds":139},{"ts":"15.07.2025 20:55:18","co2":266.76,"lux":4.88,"temp":24,"hum":50,"tds":339},{"ts":"15.07.2025 20:55:34","co2":230.64,"lux":168.25,"temp":24.3,"hum":50.3,"tds":218},{"ts":"15.07.2025 20:55:49","co2":221.25,"lux":150.67,"temp":23,"hum":50.8,"tds":226},{"ts":"15.07.2025 20:56:05","co2":246.73,"lux":161.17,"temp":24,"hum":51.6,"tds":479},{"ts":"15.07.2025 20:56:21","co2":270.18,"lux":154.33,"temp":24,"hum":49,"tds":116},{"ts":"15.07.2025 20:56:36","co2":253.32,"lux":163.86,"temp":23.5,"hum":48.4,"tds":402},{"ts":"15.07.2025 20:56:52","co2":294.71,"lux":169.23,"temp":24.7,"hum":51.3,"tds":259},{"ts":"15.07.2025 20:57:07","co2":294.71,"lux":167.77,"temp":23.2,"hum":50.5,"tds":303},{"ts":"15.07.2025 20:57:23","co2":327.85,"lux":150.67,"temp":24.8,"hum":51.2,"tds":257},{"ts":"15.07.2025 20:57:38","co2":350.95,"lux":154.58,"temp":23,"hum":49.9,"tds":394},{"ts":"15.07.2025 20:57:54","co2":209.03,"lux":159.46,"temp":23.5,"hum":50.4,"tds":192},{"ts":"15.07.2025 20:58:09","co2":206.03,"lux":158.97,"temp":23.6,"hum":48.7,"tds":107},{"ts":"15.07.2025 20:58:24","co2":347.04,"lux":155.31,"temp":24.7,"hum":48.9,"tds":124},{"ts":"15.07.2025 20:58:40","co2":347.04,"lux":175.34,"temp":23.7,"hum":48,"tds":125},{"ts":"15.07.2025 20:58:55","co2":250.01,"lux":152.14,"temp":24.4,"hum":51.3,"tds":278},{"ts":"15.07.2025 20:59:11","co2":350.95,"lux":162.88,"temp":23.4,"hum":51.3,"tds":460},{"ts":"15.07.2025 20:59:27","co2":339.3,"lux":159.95,"temp":24.1,"hum":49.5,"tds":310},{"ts":"15.07.2025 20:59:42","co2":237.01,"lux":154.33,"temp":24.8,"hum":48.3,"tds":278},{"ts":"15.07.2025 20:59:58","co2":408,"lux":153.85,"temp":23.8,"hum":49.9,"tds":324},{"ts":"15.07.2025 21:00:13","co2":350.95,"lux":152.14,"temp":23.7,"hum":50.7,"tds":139},{"ts":"15.07.2025 21:00:29","co2":350.95,"lux":162.15,"temp":23.8,"hum":50.4,"tds":435},{"ts":"15.07.2025 21:00:44","co2":383.01,"lux":156.53,"temp":23.1,"hum":50.6,"tds":120},{"ts":"15.07.2025 21:00:59","co2":287.59,"lux":155.31,"temp":24,"hum":49.3,"tds":428},{"ts":"15.07.2025 21:01:15","co2":391.25,"lux":152.87,"temp":23.8,"hum":48.2,"tds":341},{"ts":"15.07.2025 21:01:31","co2":362.8,"lux":157.75,"temp":23.4,"hum":48.1,"tds":145},{"ts":"15.07.2025 21:01:46","co2":416.51,"lux":140.66,"temp":24.1,"hum":51.6,"tds":195},{"ts":"15.07.2025 21:02:02","co2":280.56,"lux":152.87,"temp":23.6,"hum":51.2,"tds":319},{"ts":"15.07.2025 21:02:17","co2":408,"lux":145.3,"temp":24.9,"hum":50.6,"tds":185},{"ts":"15.07.2025 21:02:33","co2":416.51,"lux":140.66,"temp":24.5,"hum":49.7,"tds":178},{"ts":"15.07.2025 21:02:48","co2":362.8,"lux":0,"temp":24.7,"hum":50.5,"tds":152},{"ts":"15.07.2025 21:03:04","co2":395.4,"lux":10.01,"temp":24.2,"hum":49.8,"tds":408},{"ts":"15.07.2025 21:03:19","co2":395.4,"lux":0,"temp":24.8,"hum":50.4,"tds":168},{"ts":"15.07.2025 21:03:35","co2":412.24,"lux":135.04,"temp":24.2,"hum":50,"tds":149},{"ts":"15.07.2025 21:03:50","co2":420.8,"lux":224.42,"temp":24.3,"hum":48.9,"tds":477},{"ts":"15.07.2025 21:04:06","co2":425.12,"lux":797.31,"temp":23.7,"hum":49.1,"tds":121},{"ts":"15.07.2025 21:04:21","co2":416.51,"lux":258.36,"temp":23.9,"hum":48.3,"tds":356},{"ts":"15.07.2025 21:04:37","co2":438.19,"lux":265.93,"temp":23.6,"hum":48.5,"tds":224},{"ts":"15.07.2025 21:04:52","co2":442.6,"lux":250.06,"temp":24.6,"hum":48.7,"tds":442},{"ts":"15.07.2025 21:05:08","co2":438.19,"lux":251.04,"temp":23.5,"hum":49.2,"tds":166},{"ts":"15.07.2025 21:05:23","co2":487.9,"lux":251.04,"temp":24.8,"hum":48.5,"tds":171},{"ts":"15.07.2025 21:05:39","co2":429.45,"lux":247.13,"temp":23,"hum":50.1,"tds":315},{"ts":"15.07.2025 21:05:54","co2":391.25,"lux":252.5,"temp":24.9,"hum":51,"tds":339},{"ts":"15.07.2025 21:06:10","co2":358.83,"lux":245.91,"temp":24.8,"hum":51.8,"tds":267},{"ts":"15.07.2025 21:06:25","co2":358.83,"lux":187.3,"temp":23.6,"hum":50.2,"tds":103},{"ts":"15.07.2025 21:06:41","co2":425.12,"lux":231.5,"temp":23.6,"hum":51.8,"tds":311},{"ts":"15.07.2025 21:06:56","co2":464.96,"lux":246.89,"temp":24.5,"hum":50.6,"tds":194},{"ts":"15.07.2025 21:07:12","co2":416.51,"lux":255.92,"temp":23,"hum":50.2,"tds":307},{"ts":"15.07.2025 21:07:27","co2":438.19,"lux":256.9,"temp":24.1,"hum":48.6,"tds":351},{"ts":"15.07.2025 21:07:43","co2":316.6,"lux":255.92,"temp":24.9,"hum":50.3,"tds":301},{"ts":"15.07.2025 21:07:58","co2":416.51,"lux":256.17,"temp":23.6,"hum":48.6,"tds":288},{"ts":"15.07.2025 21:08:14","co2":412.24,"lux":260.32,"temp":24.1,"hum":48.4,"tds":157},{"ts":"15.07.2025 21:08:29","co2":294.71,"lux":257.88,"temp":23.6,"hum":48.3,"tds":446},{"ts":"15.07.2025 21:08:45","co2":416.51,"lux":253.48,"temp":24.2,"hum":49.1,"tds":466},{"ts":"15.07.2025 21:09:00","co2":412.24,"lux":154.58,"temp":24.5,"hum":50.3,"tds":107},{"ts":"15.07.2025 21:09:16","co2":648.52,"lux":224.91,"temp":24.6,"hum":49,"tds":422},{"ts":"15.07.2025 21:09:31","co2":358.83,"lux":218.8,"temp":24.2,"hum":51.1,"tds":451},{"ts":"15.07.2025 21:09:47","co2":755.38,"lux":221,"temp":23.8,"hum":50.3,"tds":222},{"ts":"15.07.2025 21:10:02","co2":664.81,"lux":218.56,"temp":24.2,"hum":49.5,"tds":435},{"ts":"15.07.2025 21:10:18","co2":565.21,"lux":241.27,"temp":24.7,"hum":50.9,"tds":119},{"ts":"15.07.2025 21:10:33","co2":555.22,"lux":245.91,"temp":24,"hum":50,"tds":243},{"ts":"15.07.2025 21:10:49","co2":483.27,"lux":242.98,"temp":24.7,"hum":51.5,"tds":270},{"ts":"15.07.2025 21:11:04","co2":343.16,"lux":243.22,"temp":24.3,"hum":49.2,"tds":313},{"ts":"15.07.2025 21:11:20","co2":497.24,"lux":242.74,"temp":24.2,"hum":51.4,"tds":151},{"ts":"15.07.2025 21:11:35","co2":455.95,"lux":244.69,"temp":24.2,"hum":49.4,"tds":186},{"ts":"15.07.2025 21:11:51","co2":429.45,"lux":238.83,"temp":24.4,"hum":49.8,"tds":313},{"ts":"15.07.2025 21:12:07","co2":378.92,"lux":240.54,"temp":23.1,"hum":51.9,"tds":408},{"ts":"15.07.2025 21:12:22","co2":260,"lux":243.22,"temp":23.6,"hum":49.2,"tds":171},{"ts":"15.07.2025 21:12:38","co2":387.12,"lux":241.03,"temp":23.6,"hum":51.4,"tds":220},{"ts":"15.07.2025 21:12:53","co2":266.76,"lux":235.9,"temp":24.6,"hum":50.8,"tds":223},{"ts":"15.07.2025 21:13:08","co2":350.95,"lux":235.9,"temp":24.3,"hum":48.4,"tds":182},{"ts":"15.07.2025 21:13:24","co2":287.59,"lux":236.63,"temp":23.5,"hum":48.8,"tds":184},{"ts":"15.07.2025 21:13:39","co2":343.16,"lux":195.36,"temp":24.3,"hum":49.9,"tds":478},{"ts":"15.07.2025 21:13:55","co2":221.25,"lux":226.86,"temp":23.8,"hum":49.2,"tds":410},{"ts":"15.07.2025 21:14:10","co2":335.46,"lux":237.36,"temp":24.2,"hum":51.1,"tds":385},{"ts":"15.07.2025 21:14:26","co2":316.6,"lux":237.36,"temp":23.6,"hum":50.6,"tds":473},{"ts":"15.07.2025 21:14:41","co2":347.04,"lux":238.1,"temp":23.1,"hum":51.3,"tds":374},{"ts":"15.07.2025 21:14:57","co2":280.56,"lux":242.74,"temp":24.5,"hum":49.2,"tds":471},{"ts":"15.07.2025 21:15:12","co2":358.83,"lux":242.98,"temp":23,"hum":49.5,"tds":138},{"ts":"15.07.2025 21:15:28","co2":815.13,"lux":234.19,"temp":23.8,"hum":48.9,"tds":421},{"ts":"15.07.2025 21:15:44","co2":802.98,"lux":243.71,"temp":23.9,"hum":50.9,"tds":163},{"ts":"15.07.2025 21:15:59","co2":600.91,"lux":233.46,"temp":24.8,"hum":50.3,"tds":418},{"ts":"15.07.2025 21:16:14","co2":412.24,"lux":241.03,"temp":23,"hum":50.2,"tds":369},{"ts":"15.07.2025 21:16:30","co2":565.21,"lux":241.76,"temp":23.7,"hum":48.8,"tds":233},{"ts":"15.07.2025 21:16:45","co2":501.95,"lux":238.58,"temp":24.5,"hum":48.8,"tds":281},{"ts":"15.07.2025 21:17:01","co2":487.9,"lux":238.1,"temp":24.8,"hum":49.4,"tds":259},{"ts":"15.07.2025 21:17:16","co2":483.27,"lux":234.19,"temp":23.6,"hum":51,"tds":319}]});
})();
