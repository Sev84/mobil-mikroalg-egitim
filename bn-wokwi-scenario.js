/* BİYO-NEFES Wokwi test branch. Browser-only educational scenarios, no Firestore writes. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const defaults = Object.freeze({temperature:23.6, humidity:51, lux:235, gas:390, tds:560, pressure:1013.2, oxygen:20.95});
  const bounds = Object.freeze({temperature:[-40,80],humidity:[0,100],lux:[0,10000],gas:[0,1023],tds:[0,1023],pressure:[500,1100],oxygen:[18,23]});
  const fields = Object.keys(defaults);
  const cities = Object.freeze({istanbul:[41.0082,28.9784],ankara:[39.9334,32.8597],izmir:[38.4237,27.1428],hatay:[36.2021,36.1606],kahramanmaras:[37.5753,36.9228],gaziantep:[37.0662,37.3833],malatya:[38.3552,38.3095],van:[38.5012,43.3729],manisa:[38.6191,27.4289],eskisehir:[39.7667,30.5256]});
  if (!$('bn-scenario')) return;
  const fmt = (n,d=1) => new Intl.NumberFormat('tr-TR',{maximumFractionDigits:d}).format(n);
  const control = k => $('bn-sim-'+k);
  const inRange = (n,lo,hi) => typeof n==='number' && Number.isFinite(n) && n>=lo && n<=hi;
  function value(k) {
    const n=Number(control(k).value);
    return inRange(n,...bounds[k]) ? n : defaults[k];
  }
  function scenario() {return Object.fromEntries(fields.map(k=>[k,value(k)]));}
  // Magnus approximation of saturation water vapour pressure (hPa).
  // Dalton gas fractions: wet fraction = dry O2 fraction × (1 − vapour partial pressure / total pressure).
  // An educational estimate, not an oxygen measurement, personal health advice, or output of this reactor.
  function oxygenEstimate(temperature,humidity,pressure,oxygen) {
    if (![temperature,humidity,pressure,oxygen].every(Number.isFinite) ||
        !inRange(temperature,...bounds.temperature)||!inRange(humidity,...bounds.humidity)||
        !inRange(pressure,...bounds.pressure)||!inRange(oxygen,...bounds.oxygen)) return null;
    const es=6.112*Math.exp((17.62*temperature)/(243.12+temperature));
    const vapour=humidity/100*es;
    if (!(vapour>=0&&vapour<pressure))return null;
    return oxygen*(1-vapour/pressure);
  }
  let latest=null,lastAt=0;
  function paint() {
    const v=scenario();
    for(const k of fields) $('bn-sim-'+k+'-out').textContent=fmt(v[k],k==='oxygen'?2:1);
    const o2=oxygenEstimate(v.temperature,v.humidity,v.pressure,v.oxygen);
    $('bn-sim-o2-estimate').textContent=o2===null?'—':'%'+fmt(o2,2);
    paintSerial();
  }
  function paintSerial(){
    const v=scenario(),age=Date.now()-lastAt;
    const ids={'gas-live':'mq135_adc','light-live':'light_adc','tds-live':'tds_adc','temp-live':'temperature_c','humidity-live':'humidity_pct'};
    for(const [id,key] of Object.entries(ids)) $('bn-sim-'+id).textContent=latest?.[key]===null||latest?.[key]===undefined?'—':fmt(latest[key]);
    if (!latest) return;
    const o2=oxygenEstimate(latest.temperature_c,latest.humidity_pct,v.pressure,v.oxygen);
    const stamp=new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'medium',timeZone:'Europe/Istanbul'}).format(lastAt);
    $('bn-sim-serial-status').textContent=(age<=12000?'Sanal devre seri kaydı':'Son sanal kayıt (güncel değil)')+' · '+stamp+' TSİ'+(o2===null?'':' · Sanal DHT22 koşullarında hesaplanan O₂ %'+fmt(o2,2))+' · GERÇEK ÖLÇÜM DEĞİL.';
  }
  function onSample(data) {
    if (data?.source!=='wokwi-simulation'||data?.schema!==1||data?.device!=='biyo-nefes-esp32')return false;
    for(const k of ['mq135_adc','light_adc','tds_adc'])if(!Number.isInteger(data[k])||!inRange(data[k],0,4095))return false;
    if(data.temperature_c!==null&&!inRange(data.temperature_c,...bounds.temperature))return false;
    if(data.humidity_pct!==null&&!inRange(data.humidity_pct,...bounds.humidity))return false;
    latest=Object.freeze({mq135_adc:data.mq135_adc,light_adc:data.light_adc,tds_adc:data.tds_adc,temperature_c:data.temperature_c,humidity_pct:data.humidity_pct});
    lastAt=Date.now();paintSerial();return true;
  }
  function onState(state) {
    latest=null;lastAt=0;paintSerial();
    $('bn-sim-serial-status').textContent=state==='starting'?'Sanal devre başlatılıyor; seri veri henüz gelmedi.':state==='stopped'?'Sanal devre durduruldu.':'Wokwi açılamadı; canlı sanal veri doğrulanmadı.';
  }
  function configureDiagram(text) {
    const v=scenario(), diagram=JSON.parse(text);
    const attrs=id=>{const p=diagram.parts.find(p=>p.id===id);if(!p)throw Error('Wokwi part missing');return p.attrs??(p.attrs={});};
    Object.assign(attrs('dht'),{temperature:String(v.temperature),humidity:String(v.humidity)});
    attrs('ldr').lux=String(v.lux);
    attrs('gas').value=String(v.gas);
    attrs('tds').value=String(v.tds);
    return JSON.stringify(diagram,null,2);
  }
  const city=$('bn-sim-city'),button=$('bn-sim-weather'),status=$('bn-sim-weather-status');
  let req=0, abort=null, weatherSeed=null;
  function invalidateWeather() {
    req++;if(abort)abort.abort();abort=null;button.disabled=false;weatherSeed=null;
  }
  city.addEventListener('change',()=>{invalidateWeather();status.textContent=city.value?'Şehir seçildi. Hava durumunu getirmek için düğmeye bas.':'Elle ayarlama · Şehir verisi istenmedi.';});
  const cache=new Map();
  function extractWeather(payload) {
    const c=payload?.current, units=payload?.current_units;
    if(!c||units?.temperature_2m!=='°C'||units?.relative_humidity_2m!=='%'||units?.surface_pressure!=='hPa'||
      !inRange(c.temperature_2m,...bounds.temperature)||!inRange(c.relative_humidity_2m,0,100)||
      !inRange(c.surface_pressure,...bounds.pressure)||typeof c.time!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(c.time)||
      payload.utc_offset_seconds!==10800||payload.timezone!=='Europe/Istanbul') return null;
    const ms=Date.parse(c.time+':00+03:00'),age=Date.now()-ms;
    if(!Number.isFinite(ms)||age< -20*60000||age>2*3600000)return null;
    return {temperature:c.temperature_2m,humidity:c.relative_humidity_2m,pressure:c.surface_pressure,time:c.time,at:Date.now()};
  }
  async function getWeather(){
    const key=city.value, point=cities[key];invalidateWeather();
    if(!point){status.textContent='Önce bir şehir seçin.';return;}
    const token=req;button.disabled=true;status.textContent='Seçilen şehrin meteoroloji modeli yükleniyor…';
    try{
      let found=cache.get(key);
      if(!found||Date.now()-found.at>10*60000){
        const localAbort=new AbortController();abort=localAbort;const timer=setTimeout(()=>localAbort.abort(),10000);
        try {
          const url=new URL('https://api.open-meteo.com/v1/forecast');
          url.searchParams.set('latitude',point[0]);url.searchParams.set('longitude',point[1]);
          url.searchParams.set('current','temperature_2m,relative_humidity_2m,surface_pressure');
          url.searchParams.set('timezone','Europe/Istanbul');
          const res=await fetch(url,{signal:localAbort.signal,credentials:'omit',referrerPolicy:'no-referrer'});
          if(!res.ok)throw Error('Weather unavailable');
          found=extractWeather(await res.json());
          if(!found)throw Error('Missing, stale or unexpected weather');
          cache.set(key,found);
        } finally {clearTimeout(timer);}
      }
      if(token!==req||key!==city.value)return;
      for(const k of ['temperature','humidity','pressure']) control(k).value=found[k];
      weatherSeed={key,time:found.time};status.textContent=city.options[city.selectedIndex].text+' · Model zamanı '+found.time.replace('T',' ')+' TSİ · Sıcaklık, nem ve basınç başlangıç değerlerine aktarıldı; ışık, gaz, TDS ve O₂ kullanıcı senaryosudur.';
      paint();
    }catch{
      if(token!==req)return;
      status.textContent='Güncel şehir hava verisi alınamadı. Mevcut elle ayarlanan değerler korundu.';
    }finally{if(token===req){button.disabled=false;abort=null;}}
  }
  button.addEventListener('click',getWeather);
  for(const k of fields)control(k).addEventListener('input',()=>{if(abort){invalidateWeather();status.textContent='Hava durumu isteği durduruldu; elle seçilen değer korundu.';}if(weatherSeed&&['temperature','humidity','pressure'].includes(k))status.textContent='Şehir başlangıç koşulu elle değiştirildi · '+weatherSeed.time.replace('T',' ')+' TSİ · Güncel senaryo, gerçek ölçüm değil.';paint();});
  $('bn-sim-reset').addEventListener('click',()=>{invalidateWeather();city.value='';for(const k of fields)control(k).value=defaults[k];status.textContent='Elle ayarlama · Varsayılan senaryo.';paint();});
  $('bn-sim-start').addEventListener('click',()=>window.bnWokwiControls?.applyScenario());
  setInterval(()=>{if(latest)paintSerial();},5000);
  // No network writes; used only by Wokwi's existing origin-validated serial bridge.
  window.bnWokwiScenario=Object.freeze({configureDiagram,onSample,onState});
  paint();
})();
