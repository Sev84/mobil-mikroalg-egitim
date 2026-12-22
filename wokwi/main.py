# BIYO-NEFES | Wokwi ESP32 classroom circuit, USB serial only.
# Analogue inputs represent relative ADC levels, not calibrated concentrations.
from machine import Pin, ADC
import time
import dht
import ujson

climate = dht.DHT22(Pin(4))

def channel(pin):
    sensor = ADC(Pin(pin))
    sensor.atten(ADC.ATTN_11DB)
    return sensor

gas = channel(34)
light = channel(35)
tds = channel(32)
print("BIYO-NEFES | Wokwi | Sanal ESP32")
print("Gaz, isik ve TDS degerleri ham ADC sayimidir.")
while True:
    time.sleep_ms(2200)
    temperature = None
    humidity = None
    try:
        climate.measure()
        temperature = climate.temperature()
        humidity = climate.humidity()
        weather = "{} C | Nem %{}".format(climate.temperature(), climate.humidity())
    except OSError:
        weather = "DHT22 okunamadi"
    gas_adc, light_adc, tds_adc = gas.read(), light.read(), tds.read()
    print("{} | Gaz {} | Isik {} | TDS {}".format(
        weather, gas_adc, light_adc, tds_adc))
    print("BN_WOKWI_1 " + ujson.dumps({
        "source": "wokwi-simulation", "schema": 1, "device": "biyo-nefes-esp32",
        "mq135_adc": gas_adc, "light_adc": light_adc, "tds_adc": tds_adc,
        "temperature_c": temperature, "humidity_pct": humidity
    }))
