// Wokwi test branch only: independent read-only simulation telemetry.
(() => {
    'use strict';
    const path = Object.freeze(['artifacts', 'default-app-id', 'public', 'data', 'wokwi_simulation', 'biyo-nefes-esp32', 'samples']);
    const lines = document.getElementById('wokwi-cloud-telemetry');
    if (!lines) return;
    const units = Object.freeze({mq135_adc: 'MQ-135', light_adc: 'Işık', tds_adc: 'TDS'});
    let off = null, generation = 0, sample = null, status = '';
    function paint() {
        if (!sample) {
            lines.textContent = 'Wokwi simülasyon verisi · ' + status + ' Gerçek ESP32 ölçümü değildir.';
            return;
        }
        const stamp = new Intl.DateTimeFormat('tr-TR', {
            timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'medium'
        }).format(sample.ms);
        const elapsed = Date.now() - sample.ms;
        const state = elapsed >= 0 && elapsed <= 120000 && navigator.onLine !== false
            ? 'Güncel simülasyon kaydı' : 'Son simülasyon kaydı (güncel değil)';
        const fields = Object.keys(units).map(k => units[k] + ': ' + sample[k] + ' ADC');
        if (sample.temperature_c !== null) fields.push(sample.temperature_c + ' °C');
        if (sample.humidity_pct !== null) fields.push('%' + sample.humidity_pct + ' nem');
        lines.textContent = state + ' · ' + stamp + ' (TSİ) · ' + fields.join(' · ') + ' · Gerçek ESP32 ölçümü değildir.';
    }
    function parse(data) {
        if (data?.source !== 'wokwi-simulation' || data.schema !== 1 || data.device !== 'biyo-nefes-esp32') return null;
        const ms = data.timestamp?.toMillis?.();
        if (!Number.isFinite(ms) || ms <= 0 || ms > Date.now() + 30000) return null;
        const adc = k => Number.isInteger(data[k]) && data[k] >= 0 && data[k] <= 4095;
        if (!Object.keys(units).every(adc)) return null;
        const optional = (k, min, max) => data[k] === null || (Number.isFinite(data[k]) && data[k] >= min && data[k] <= max);
        if (!optional('temperature_c', -40, 80) || !optional('humidity_pct', 0, 100)) return null;
        return { ms, mq135_adc: data.mq135_adc, light_adc: data.light_adc, tds_adc: data.tds_adc,
            temperature_c: data.temperature_c, humidity_pct: data.humidity_pct };
    }
    function stop(reason = 'Firestore oturumu bekleniyor.') {
        generation++;
        if (off) { off(); off = null; }
        sample = null;
        status = reason;
        paint();
    }
    function start(db, sdk) {
        stop('Sunucudan simülasyon kaydı bekleniyor.');
        const current = generation;
        try {
            const ref = sdk.collection(db, ...path);
            const request = sdk.query(ref, sdk.orderBy('timestamp', 'desc'), sdk.limit(10));
            off = sdk.onSnapshot(request, {includeMetadataChanges: true}, snap => {
                if (current !== generation) return;
                if (snap.metadata?.fromCache !== false || snap.metadata?.hasPendingWrites !== false) {
                    sample = null;
                    status = 'Sunucu bağlantısı doğrulanamadı.';
                } else {
                    sample = snap.docs.map(d => parse(d.data())).find(Boolean) || null;
                    status = 'Sunucuda geçerli simülasyon kaydı yok.';
                }
                paint();
            }, err => {
                if (current !== generation) return;
                sample = null;
                status = err?.code === 'permission-denied'
                    ? 'Ayrı simülasyon koleksiyonu için okuma izni yok.'
                    : 'Simülasyon Firestore bağlantısı kurulamadı.';
                paint();
            });
        } catch {
            stop('Simülasyon Firestore dinleyicisi başlatılamadı.');
        }
    }
    window.addEventListener('offline', () => { sample = null; status = 'Tarayıcı çevrimdışı.'; paint(); });
    window.addEventListener('online', () => paint());
    setInterval(paint, 10000);
    window.bnWokwiTelemetry = Object.freeze({start, stop});
    stop();
})();
