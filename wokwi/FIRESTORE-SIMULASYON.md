# BİYO-NEFES | Wokwi Firestore deneme dalı

Bu dal yayımlanan sayfanın yerine geçmez. Firebase projesi **biqalgco2-hava-istasyonu** değişmez. Gerçek ESP32'nin anlık/geçmiş dinleyicileri, yolları ve grafikleri değişmez.

## Veri sözleşmesi

- Ayrı koleksiyon: `artifacts/default-app-id/public/data/wokwi_simulation/biyo-nefes-esp32/samples`.
- Sanal devre seri monitörü `BN_WOKWI_1 ` ile başlayan JSON üretir. Kaynak `wokwi-simulation`, `schema: 1`, `device: biyo-nefes-esp32`.
- `mq135_adc`, `light_adc`, `tds_adc` ham ADC sayımıdır (0–4095). Kalibre CO₂ ppm, lüks veya TDS ppm değildir. `temperature_c` ve `humidity_pct` sanal DHT22 ölçümleridir; hata halinde boş (null).
- Yükleyici zamanı istemciden kabul etmez; istekte Firestore sunucu zaman damgası ister. Yeni rastgele belge kimliği ile yalnız ekler.
- Yeni panel ayrı `onSnapshot` üzerinden son 10 simülasyon kaydını dinler; en yeni geçerli örneği gösterir. Önbellek/pending kayıtlar ölçüm olarak gösterilmez. Simülasyon hiçbir gerçek veri kartına ya da grafiğine aktarılmaz.

## Önce yerel ve kuru deneme

1. Bir yerel HTTP sunucusundan deneme dalını açın. **Wokwi’yi başlat** düğmesiyle seri monitörü açın. Wokwi gömülü sayfa bağlantısı yoksa devre dosyalarını doğrudan Wokwi’de açın.
2. Seri monitör çıktılarını bir metin dosyasına kopyalayın ve `python wokwi/relay.py < serial.txt` çalıştırın. Yalnız geçerli satır sayılır; ağ erişimi ve yazma yok.
3. Firebase Console’da projenin yeniden etkin olduğunu ve var olan (default) veritabanının erişilebilir olduğunu doğrulayın. Askı aşılmaz; başka proje açılmaz.
4. Yetkili yönetici gerçek yolları etkilemeden yalnız bu koleksiyona özel okuma/yazma yetkisini incelemeli. Yazma yalnız anonim olmayan, belirlenmiş bir operatöre ait Firebase Auth ID tokenıyla; örneğin `wokwiTelemetryWriter` erişim niteliği + kimlik yetkilendirmesi ile. Kurallar tam şemayı ve ham ADC sınırlarını, `source`, `schema`, `device` değerlerini ve sunucu zamanına denk `timestamp` şartını denetlemeli; update/delete denemeleri reddedilmeli. Olumlu/olumsuz Emulator testi olmadan yazmayı başlatmayın. Bu dal kural, hesap, anahtar ve erişim yetkisi oluşturmaz.
5. Kural testleri ve yetki doğrulamasından sonra: `python wokwi/relay.py --write --policy-verified < serial.txt`. Yetkili operatör mevcut kısa ömürlü Firebase Auth ID tokenını gizli isteme girer; dosyaya, terminal komutuna veya Wokwi paylaşımına eklemeyin. Araç en fazla 10 saniyede bir ayrı koleksiyonda yeni kayıt denemesi yapar; sunucu hatasında durur.
6. Herkese açık yazma, yönetici/servis anahtarı, demo hesap veya sahte canlı veri yoktur. Bu dalda anahtar eklenmemiştir. Uçtan uca Firestore testi proje ve yetki geri gelmeden yapılmış sayılmaz.
