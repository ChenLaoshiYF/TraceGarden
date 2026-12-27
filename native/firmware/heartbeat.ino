// USB/UART 串口心跳，115200 baud。无需外接元件。
#include <Arduino.h>

void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.print("TraceGarden | uptime ms = ");
  Serial.println(millis());
  delay(1000);
}
