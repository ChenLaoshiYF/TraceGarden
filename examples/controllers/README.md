# 控制器按键实验

可在迹光 0.40.0 的控制器引脚表中点「按键实验」，或解压后打开下表所列的 .tgarden 工程。左边为控制器，右边为 170 孔板和电源。外接开发板放在台面上，直插器件跨 400 孔板的中缝。每个工程只有两根电源线、信号线和参考地线。右板第 7 列连接两个电阻，第 13 列连接 R2 与开关，两组各占不同插孔。

1. 启动仿真，切换 SW1。试算条显示相对控制器参考地的输入电压。点击「高亮」查看该网络。R1 为 10 kΩ 上拉，R2 为 1 kΩ 串联电阻。断开时输入接近电源电压。闭合时电压约为电源电压的 1/11。
2. 把 R2 改成 10 kΩ，再闭合开关。两个等值电阻分压，此时读数应接近电源电压的一半。
3. 恢复电阻值后断开 SW1，选择 U1 的 GPIO 负载试算。用下表信号和参考端，假设输出电阻 25 Ω。拉低时输入点约为电源电压的 1/401。表内数值来自回读的求解记录，保留四位小数。

本练习只模拟外部网络。内部电路按开路处理，未运行主控代码。为突出上拉和分压，省略 MCU 其余电源、复位、时钟、去耦和调试线路。请勿把它当作实物最小系统或生产用 PCB。不同型号的电气限制须参考对应器件手册。

| 工程 | 信号 | 参考 | 断开 V | 闭合 V | 拉低 V | 占孔数 |
|---|---|---|---:|---:|---:|---:|
| [AT89S51](tg14-at89s51.tgarden) | P1.0 | GND | 5.0000 | 0.4545 | 0.0125 | 52 |
| [AT89S52](tg14-at89s52.tgarden) | P1.0 | GND | 5.0000 | 0.4545 | 0.0125 | 52 |
| [ATmega168PA](tg14-atmega168pa.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 40 |
| [ATmega16A](tg14-atmega16a.tgarden) | PB0/T0 | GND | 5.0000 | 0.4545 | 0.0125 | 52 |
| [ATmega328P](tg14-atmega328p.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 40 |
| [ATmega32A](tg14-atmega32a.tgarden) | PB0/T0 | GND | 5.0000 | 0.4545 | 0.0125 | 52 |
| [ATmega48PA](tg14-atmega48pa.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 40 |
| [ATmega88PA](tg14-atmega88pa.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 40 |
| [ATtiny2313A](tg14-attiny2313a.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 32 |
| [ATtiny25](tg14-attiny25.tgarden) | PB0/MOSI | GND | 5.0000 | 0.4545 | 0.0125 | 20 |
| [ATtiny45](tg14-attiny45.tgarden) | PB0/MOSI | GND | 5.0000 | 0.4545 | 0.0125 | 20 |
| [ATtiny85](tg14-attiny85.tgarden) | PB0/MOSI | GND | 5.0000 | 0.4545 | 0.0125 | 20 |
| [ESP32 DOIT DevKit V1 30P](tg14-esp32-doit-devkit-v1-30p.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-C3-DevKitC-02](tg14-esp32-c3-devkitc-02.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-C3-DevKitM-1](tg14-esp32-c3-devkitm-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-C5-DevKitC-1](tg14-esp32-c5-devkitc-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-C6-DevKitC-1](tg14-esp32-c6-devkitc-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-C6-DevKitM-1](tg14-esp32-c6-devkitm-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-C61-DevKitC-1](tg14-esp32-c61-devkitc-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-DevKitC V4](tg14-esp32-devkitc-v4.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-H2-DevKitM-1](tg14-esp32-h2-devkitm-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-PICO-DevKitM-2](tg14-esp32-pico-devkitm-2.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-S2-DevKitC-1](tg14-esp32-s2-devkitc-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-S2-Saola-1](tg14-esp32-s2-saola-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-S3-DevKitC-1](tg14-esp32-s3-devkitc-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [ESP32-S3-DevKitM-1](tg14-esp32-s3-devkitm-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [MSP430G2553](tg14-msp430g2553.tgarden) | P1.0/A0 | DVSS | 3.3000 | 0.3000 | 0.0082 | 32 |
| [PIC16F84A](tg14-pic16f84a.tgarden) | RA0 | VSS | 5.0000 | 0.4545 | 0.0125 | 30 |
| [PIC16F874A](tg14-pic16f874a.tgarden) | RA0/AN0 | VSS | 5.0000 | 0.4545 | 0.0125 | 52 |
| [PIC16F877A](tg14-pic16f877a.tgarden) | RA0/AN0 | VSS | 5.0000 | 0.4545 | 0.0125 | 52 |
| [Raspberry Pi Pico](tg14-raspberry-pi-pico.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [Raspberry Pi Pico 2](tg14-raspberry-pi-pico-2.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [Raspberry Pi Pico 2 W](tg14-raspberry-pi-pico-2-w.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [Raspberry Pi Pico H](tg14-raspberry-pi-pico-h.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [Raspberry Pi Pico W](tg14-raspberry-pi-pico-w.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [Raspberry Pi Pico WH](tg14-raspberry-pi-pico-wh.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [STM32 NUCLEO-F031K6](tg14-stm32-nucleo-f031k6.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-F042K6](tg14-stm32-nucleo-f042k6.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-F103RB](tg14-stm32-nucleo-f103rb.tgarden) | PB6 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [STM32 NUCLEO-F301K8](tg14-stm32-nucleo-f301k8.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-F303K8](tg14-stm32-nucleo-f303k8.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-F303RE](tg14-stm32-nucleo-f303re.tgarden) | PB6 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [STM32 NUCLEO-F401RE](tg14-stm32-nucleo-f401re.tgarden) | PB6 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [STM32 NUCLEO-F411RE](tg14-stm32-nucleo-f411re.tgarden) | PB6 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [STM32 NUCLEO-F446RE](tg14-stm32-nucleo-f446re.tgarden) | PB6 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [STM32 NUCLEO-G031K8](tg14-stm32-nucleo-g031k8.tgarden) | PB0/D6 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-G431KB](tg14-stm32-nucleo-g431kb.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-L011K4](tg14-stm32-nucleo-l011k4.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-L031K6](tg14-stm32-nucleo-l031k6.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-L412KB](tg14-stm32-nucleo-l412kb.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-L432KC](tg14-stm32-nucleo-l432kc.tgarden) | PB0/D3 | GND | 3.3000 | 0.3000 | 0.0082 | 42 |
| [STM32 NUCLEO-L476RG](tg14-stm32-nucleo-l476rg.tgarden) | PB6 | GND | 3.3000 | 0.3000 | 0.0082 | 10 |
| [STM32F103C8T6 Blue Pill](tg14-stm32f103c8t6-blue-pill.tgarden) | PB0 | GND | 3.3000 | 0.3000 | 0.0082 | 52 |
| [STM32F401CCU6 Black Pill V1.2](tg14-stm32f401ccu6-black-pill-v1-2.tgarden) | PB0 | GND | 3.3000 | 0.3000 | 0.0082 | 52 |
| [STM32F401CEU6 Black Pill V3.0](tg14-stm32f401ceu6-black-pill-v3-0.tgarden) | PB0 | GND | 3.3000 | 0.3000 | 0.0082 | 52 |
| [STM32F411CEU6 Black Pill V2.0](tg14-stm32f411ceu6-black-pill-v2-0.tgarden) | PB0 | GND | 3.3000 | 0.3000 | 0.0082 | 52 |
