(() => {
'use strict';
const byId = id => document.getElementById(id);
const ui = {
    badge: byId('hdr-visitor-badge'), count: byId('vis-total-count'), scope: byId('bn-scope'),
    list: byId('visitor-log-list'), form: byId('visitor-form'), name: byId('vis-name'),
    role: byId('vis-role'), station: byId('vis-city'), province: byId('vis-province'),
    note: byId('bn-geo-note'), ask: byId('bn-choice'), locate: byId('bn-locate')
};
const names = ["Adana", "Adıyaman", "Afyonkarahisar", "Ağrı", "Aksaray", "Amasya", "Ankara", "Antalya", "Ardahan", "Artvin", "Aydın", "Balıkesir", "Bartın", "Batman", "Bayburt", "Bilecik", "Bingöl", "Bitlis", "Bolu", "Burdur", "Bursa", "Çanakkale", "Çankırı", "Çorum", "Denizli", "Diyarbakır", "Düzce", "Edirne", "Elazığ", "Erzincan", "Erzurum", "Eskişehir", "Gaziantep", "Giresun", "Gümüşhane", "Hakkâri", "Hatay", "Iğdır", "Isparta", "İstanbul", "İzmir", "Kahramanmaraş", "Karabük", "Karaman", "Kars", "Kastamonu", "Kayseri", "Kırıkkale", "Kırklareli", "Kırşehir", "Kilis", "Kocaeli", "Konya", "Kütahya", "Malatya", "Manisa", "Mardin", "Mersin", "Muğla", "Muş", "Nevşehir", "Niğde", "Ordu", "Osmaniye", "Rize", "Sakarya", "Samsun", "Siirt", "Sinop", "Sivas", "Şanlıurfa", "Şırnak", "Tekirdağ", "Tokat", "Trabzon", "Tunceli", "Uşak", "Van", "Yalova", "Yozgat", "Zonguldak"];
const validProvinces = new Set(names);
const choices = field => new Set(Array.from(field.options, o => o.value));
const stations = choices(ui.station), roles = choices(ui.role);
for (const n of names) ui.province.add(new Option(n, n));
const clean = text => typeof text === 'string' ? text.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gu, '').trim().slice(0, 28) : '';
const valid = (values, x) => values.has(x) ? x : '';
const profile = (x = {}) => ({
    name: clean(x.name), role: valid(roles, x.role),
    station: valid(stations, x.station), province: valid(validProvinces, x.province)
});
const usable = () => !document.hidden && !departed;
const interval = 20000, lifetime = 65000;
let departed = false, me = profile(), remote = null, live = null, offset = 0, ticket = 0;
let checking = true, geoTicket = 0, boundaries;
const timer = setTimeout(() => { checking = false; render(); }, 9000);

// Each open connection has its own disposable node. Multiple tabs using the same
// anonymous Firebase identity contribute just one person to the visible count.
function freshVisitors(data, now) {
    const result = [];
    if (!data || typeof data !== 'object') return result;
    for (const [id, tabs] of Object.entries(data)) {
        let newest = null;
        if (!tabs || typeof tabs !== 'object') continue;
        for (const item of Object.values(tabs)) {
            if (!item || !Number.isFinite(item.seenAt) || item.seenAt <= now - lifetime ||
                item.seenAt > now + 5000) continue;
            if (!newest || item.seenAt > newest.seenAt) newest = item;
        }
        if (newest) result.push({id, ...profile(newest)});
    }
    return result;
}
function el(tag, cls, label) {
    const node = document.createElement(tag);
    node.className = cls;
    if (label) node.textContent = label;
    return node;
}
function render() {
    const visible = usable();
    const now = Date.now() + offset;
    const connected = visible && live && live.ack && live.updated > Date.now() - lifetime &&
        live.snapshot?.[remote.uid]?.[live.ref.key]?.seenAt > now - lifetime && remote.online;
    const others = connected ? freshVisitors(live.snapshot, now).filter(v => v.id !== remote.uid) : [];
    const rows = visible ? [{...me, self:true}, ...others] : [];
    const count = rows.length;
    ui.badge.textContent = 'Aktif ziyaretçi: ' + count + (connected ? '' : ' · Bu cihaz');
    ui.count.textContent = (connected ? 'Aktif: ' : 'Bu cihaz: ') + count;
    ui.scope.textContent = !visible ? 'Bu sekme arka planda.' : connected
        ? 'Firebase bağlantısı açık. Görünür sekmelerdeki ziyaretçiler listelenir.'
        : checking ? 'Firebase bağlantısı kontrol ediliyor. Şu anda yalnızca bu cihaz görünüyor.'
        : 'Yalnızca bu cihaz görünüyor. Firebase üzerinden diğer ziyaretçilere ulaşılamadı.';
    const fragment = document.createDocumentFragment();
    for (const visitor of rows) {
        const row = el('div', 'flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200');
        const left = el('div', 'min-w-0 break-words');
        const title = (visitor.name || 'Anonim ziyaretçi') + (visitor.self ? ' (siz)' : '');
        left.appendChild(el('div','font-extrabold text-sm text-[#073B4C]', title));
        const details = [visitor.province || 'İl paylaşılmadı', visitor.role,
            visitor.station && 'İzlenen istasyon: ' + visitor.station].filter(Boolean).join(' • ');
        left.appendChild(el('div','text-xs text-[#118AB2] font-semibold', details));
        const badge = el('span','px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold whitespace-nowrap', '● Aktif');
        row.append(left, badge);
        fragment.appendChild(row);
    }
    ui.list.replaceChildren(fragment);
}

function stop() {
    const old = live;
    live = null;
    if (!old) return;
    old.unsubscribe?.();
    // The server has its own removal registered before the first public write.
    // Cancel it only after successful explicit removal for a hidden tab.
    if (old.registered && !old.writing && old.conn.online) old.leave.cancel().catch(() => {});
    if (old.writing && old.conn.online) {
        old.conn.sdk.remove(old.ref).then(() => old.leave.cancel()).catch(() => {});
    }
}
function fail(session) {
    if (live !== session) return;
    checking = false;
    stop();
    render();
}
function pulse() {
    const s = live;
    if (!s?.writing || !usable() || !s.conn.online) return;
    const sdk = s.conn.sdk;
    sdk.set(s.ref, {...me, seenAt:sdk.serverTimestamp()}).then(() => {
        if (s !== live) return;
        s.updated = Date.now();
        s.ack = true;
        render();
    }).catch(() => fail(s));
}
async function start() {
    if (!usable() || !remote?.online || live) return;
    const conn = remote, sdk = conn.sdk;
    const ref = sdk.push(sdk.child(conn.root, conn.uid));
    const s = live = {conn, ref, leave:sdk.onDisconnect(ref)};
    try {
        await s.leave.remove();
        if (live !== s) { s.leave.cancel().catch(() => {}); return; }
        s.registered = true;
        s.unsubscribe = sdk.onValue(conn.root, snap => {
            if (s !== live) return;
            s.snapshot = snap.val() || {};
            // Never send a profile to a write-only visitor list.
            if (!s.writing) {
                s.writing = true;
                pulse();
            }
            render();
        }, () => fail(s));
    } catch { fail(s); }
}
function disconnect() {
    window.bnStats?.offline();
    ticket++;
    stop();
    remote?.offState?.();
    remote?.offClock?.();
    remote = null;
    offset = 0;
    render();
}
function unavailable() {
    checking = false;
    clearTimeout(timer);
    render();
}
async function connect(app, uid) {
    if (!uid || remote?.uid === uid) return;
    disconnect();
    const id = ticket;
    try {
        const sdk = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js');
        if (id !== ticket) return;
        // Reuse the device project's existing authenticated Firebase app.
        // This separate presence path never touches Firestore sensor documents.
        const db = sdk.getDatabase(app);
        const root = sdk.ref(db, 'artifacts/default-app-id/public/data/active_visitors');
        const c = remote = {uid, sdk, root, online:false};
        c.offClock = sdk.onValue(sdk.ref(db, '.info/serverTimeOffset'), snap => {
            if (remote === c) offset = Number(snap.val()) || 0;
        });
        c.offState = sdk.onValue(sdk.ref(db, '.info/connected'), snap => {
            if (remote !== c) return;
            c.online = snap.val() === true;
            if (c.online) { start(); window.bnStats?.connect(sdk, db, () => offset); }
            else { stop(); window.bnStats?.offline(); }
            render();
        }, () => { if (remote === c) { disconnect(); unavailable(); } });
    } catch { if (id === ticket) { disconnect(); unavailable(); } }
}
window.bnVisitors = {connect, disconnect, unavailable};
function sync() {
    if (usable()) start();
    else stop();
    render();
}
document.addEventListener('visibilitychange', sync);
window.addEventListener('pagehide', () => { departed = true; sync(); });
window.addEventListener('pageshow', () => { departed = false; sync(); });
window.addEventListener('offline', () => { stop(); unavailable(); });
window.addEventListener('online', sync);
setInterval(() => { if (usable()) { pulse(); render(); } }, interval);

// No reverse-geocoding service. Only the province name can leave this browser.
// © OpenStreetMap contributors (ODbL 1.0), https://osm.org/copyright
// Simplified province boundaries: https://github.com/topografya/veri
function provinceAt(topology, lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const {scale, translate} = topology.transform;
  const x = (lon - translate[0]) / scale[0], y = (lat - translate[1]) / scale[1];
  if (x < 0 || y < 0 || x > 1000000 || y > 1000000) return null;
  const arcs = topology.arcs.map(deltas => {
    let ax=0, ay=0, inside=false;
    for (let i=0; i<deltas.length; i++) {
      const bx=ax+deltas[i][0], by=ay+deltas[i][1];
      if (i && (ay>y)!==(by>y) && x<ax+(bx-ax)*(y-ay)/(by-ay)) inside=!inside;
      ax=bx; ay=by;
    }
    return inside;
  });
  const contains = polygon => {
    let inside=false;
    for (const ring of polygon) for (const id of ring) {
      if (arcs[id < 0 ? ~id : id]) inside=!inside;
    }
    return inside;
  };
  const match=topology.objects.il.geometries.find(g =>
    g.type === 'Polygon' ? contains(g.arcs) : g.arcs.some(contains));
  return match ? match.properties.il_adi : null;
}

const prefKey = 'bn:province-choice:1';
function remember(choice) {
    try { sessionStorage.setItem(prefKey, choice); } catch {}
    ui.ask.hidden = true;
}
function remembered() {
    try { return sessionStorage.getItem(prefKey); } catch { return null; }
}
function setProvince(city, note) {
    ui.province.value = valid(validProvinces, city);
    me.province = ui.province.value;
    ui.note.textContent = note;
    render();
    pulse();
}
function cancelGeo() {
    geoTicket++;
    ui.locate.disabled = false;
    remember('skip');
}
function locate() {
    const id = ++geoTicket;
    remember('skip');
    const finish = (city, note) => {
        if (geoTicket !== id) return;
        ui.locate.disabled = false;
        if (city) remember('yes');
        setProvince(city, note);
        if (typeof notify === 'function') notify(note);
    };
    if (!navigator.geolocation || !window.isSecureContext) {
        finish('', 'Konum kullanılamıyor. İsterseniz ilinizi listeden seçin.');
        return;
    }
    ui.locate.disabled = true;
    ui.note.textContent = 'İl bilgisi için konum izni bekleniyor…';
    navigator.geolocation.getCurrentPosition(async position => {
        if (geoTicket !== id) return;
        try {
            if (!boundaries) {
                const response = await fetch('./bn-iller.topo.json', {credentials:'omit', cache:'force-cache'});
                if (!response.ok) throw Error('Sınır verisi yok');
                boundaries = await response.json();
            }
            const city = provinceAt(boundaries, position.coords.latitude, position.coords.longitude);
            if (!city || !validProvinces.has(city)) {
                finish('', 'Türkiye içinde bir il belirlenemedi. İl paylaşmadan devam edebilirsiniz.');
                return;
            }
            finish(city, 'Bulunan il: ' + city + '. Yalnızca il adı gösterilir. Listeden değiştirebilirsiniz.');
        } catch { finish('', 'İl bilgisi alınamadı. İsterseniz listeden seçin.'); }
    }, err => {
        finish('', err.code === 1 ? 'İzin verilmedi. İl paylaşılmıyor.' : 'Konum alınamadı. İsterseniz ilinizi seçin.');
    }, {enableHighAccuracy:false, maximumAge:60000, timeout:10000});
}
ui.locate.addEventListener('click', locate);
byId('bn-share').addEventListener('click', locate);
byId('bn-skip').addEventListener('click', cancelGeo);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !ui.ask.hidden) cancelGeo(); });
ui.province.addEventListener('change', () => {
    cancelGeo();
    if (!ui.province.value) setProvince('', 'İl paylaşılmıyor.');
    else ui.note.textContent = 'Seçtiğiniz ili paylaşmak için bilgilerinizi güncelleyin.';
});
ui.form.addEventListener('submit', e => {
    e.preventDefault();
    cancelGeo();
    me = profile({name:ui.name.value, station:ui.station.value, role:ui.role.value, province:ui.province.value});
    setProvince(me.province, me.province ? 'Aktif listedeki iliniz: ' + me.province : 'İl paylaşılmıyor.');
    if (typeof notify === 'function') notify('Bu oturumdaki bilgileriniz güncellendi.');
});
byId('bn-anonymous').addEventListener('click', () => {
    cancelGeo();
    ui.form.reset();
    me = profile();
    setProvince('', 'Anonim olarak görünüyorsunuz. İl paylaşılmıyor.');
});
byId('btn-open-checkin').addEventListener('click', () => {
    byId('firebase-visitors').scrollIntoView({behavior:'smooth'});
    ui.locate.focus({preventScroll:true});
});
render();
if (remembered() === 'yes') locate();
else if (!remembered() && navigator.geolocation && window.isSecureContext) ui.ask.hidden = false;
})();
