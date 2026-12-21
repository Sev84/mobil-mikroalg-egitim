# BIYO-NEFES | Wokwi ESP32 classroom circuit, USB serial only.
# Analogue inputs represent relative ADC levels, not calibrated concentrations.
from machine import Pin, ADC
import time
import dht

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
    try:
        climate.measure()
        weather = "{} C | Nem %{}".format(climate.temperature(), climate.humidity())
    except OSError:
        weather = "DHT22 okunamadi"
    print("{} | Gaz {} | Isik {} | TDS {}".format(
        weather, gas.read(), light.read(), tds.read()))
