#!/usr/bin/env python3
"""Read Wokwi serial output; dry-run unless --write is explicitly supplied."""
import argparse
import getpass
import json
import math
import sys
import time
import urllib.error
import urllib.request
import uuid

PROJECT = "biqalgco2-hava-istasyonu"
COLLECTION = "artifacts/default-app-id/public/data/wokwi_simulation/biyo-nefes-esp32/samples"
PREFIX = "BN_WOKWI_1 "
FIELDS = {"source", "schema", "device", "mq135_adc", "light_adc", "tds_adc", "temperature_c", "humidity_pct"}
ADC = ("mq135_adc", "light_adc", "tds_adc")

def parse(line):
    if not line.startswith(PREFIX) or len(line) > 1024:
        return None
    try:
        data = json.loads(line[len(PREFIX):])
    except (ValueError, TypeError):
        return None
    if not isinstance(data, dict) or set(data) != FIELDS or (
        data["source"], type(data["schema"]), data["schema"], data["device"]
    ) != ("wokwi-simulation", int, 1, "biyo-nefes-esp32"):
        return None
    for name in ADC:
        if type(data[name]) is not int or not 0 <= data[name] <= 4095:
            return None
    for name, low, high in (("temperature_c", -40, 80), ("humidity_pct", 0, 100)):
        value = data[name]
        if value is not None and (type(value) not in (int, float) or not low <= value <= high):
            return None
    return data

def body(data):
    fields = {}
    for key, val in data.items():
        if val is None:
            fields[key] = {"nullValue": None}
        elif isinstance(val, str):
            fields[key] = {"stringValue": val}
        elif isinstance(val, int):
            fields[key] = {"integerValue": str(val)}
        else:
            fields[key] = {"doubleValue": val}
    path = f"projects/{PROJECT}/databases/(default)/documents/{COLLECTION}/{uuid.uuid4().hex}"
    return {"writes": [{
        "update": {"name": path, "fields": fields},
        "updateTransforms": [{"fieldPath": "timestamp", "setToServerValue": "REQUEST_TIME"}],
        "currentDocument": {"exists": False}
    }]}

def write(data, token):
    url = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents:commit"
    request = urllib.request.Request(url, data=json.dumps(body(data), allow_nan=False).encode(), method="POST",
        headers={"Authorization": "Bearer "+token, "Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=10) as response:
        result = json.load(response)
        if not result.get("commitTime"):
            raise RuntimeError("Sunucudan kayıt zamanı dönmedi.")
        return result["commitTime"]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="Gerçek simülasyon koleksiyonuna yazmayı açıkça etkinleştir.")
    ap.add_argument("--policy-verified", action="store_true",
        help="Yönetici, yalnız yetkili Wokwi operatörüne bu koleksiyonda create izni verildiğini doğruladı.")
    args = ap.parse_args()
    if args.write and not args.policy_verified:
        ap.error("--write için dar kapsamlı Firestore izinlerinin önce doğrulanması gerekir.")
    token = None
    if args.write:
        token = getpass.getpass("Yetkili Wokwi operatörünün Firebase ID tokenı (saklanmaz): ").strip()
        if not token:
            ap.error("Yetkili Firebase oturumu zorunlu.")
    last_sent = -math.inf
    accepted = sent = 0
    for line in sys.stdin:
        data = parse(line)
        if not data:
            continue
        accepted += 1
        if not args.write or time.monotonic() - last_sent < 10:
            continue
        try:
            print("Simülasyon kaydı sunucuya ulaştı:", write(data, token), flush=True)
        except urllib.error.HTTPError as exc:
            sys.exit(f"Firestore yazmayı reddetti (HTTP {exc.code}). Yazma durduruldu; gerçek yol kullanılmadı.")
        except (OSError, ValueError, RuntimeError):
            sys.exit("Firestore bağlantısı veya yanıtı doğrulanamadı. Yazma durduruldu; otomatik tekrar yapılmadı.")
        last_sent = time.monotonic()
        sent += 1
    print(f"Geçerli simülasyon satırı: {accepted}; buluta yazılan: {sent}.", flush=True)
    return 0 if accepted else 1

if __name__ == "__main__":
    raise SystemExit(main())
