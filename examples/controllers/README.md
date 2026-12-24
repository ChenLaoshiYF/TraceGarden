# 控制器外接按键试算

解压后直接在迹光 0.32.1 或更新版本中打开所选 .tgarden 工程。左侧是控制器，右侧是测试用按键电路。R1 为 10 kΩ 上拉，R2 为 1 kΩ 串联电阻。各文件的连接点、封装脚序和试算电平对应不同器件。开发模块按外接排针处理。

1. 启动直流仿真，切换 SW1，比较 R1 两端电压。表中输入脚电压等于电源电压减去 R1 上的压降。闭合时近似为电源的 1/11。
2. 重新断开 SW1，选择 U1，点 GPIO 负载试算，按下表选择输出与参考脚，假设输出电阻 25 Ω。低电平时输入点约为电源的 1/401。表内数值来自工程回读，保留四位小数。
3. 切换原理图查看脚号，或到布线菜单检查两块板的跳线与孔位。工程没有布完 PCB。

这里仅考察外接网络。控制器内部为未建模件，芯片其余电源、复位、时钟、去耦与下载电路省略。没有运行固件，不能作为实物接线图。实际电平、推挽或开漏特性及最大电流必须按器件手册核对。

| 工程 | 信号 | 参考 | 断开 V | 闭合 V | 拉低 V | 已用孔 |
|---|---|---|---:|---:|---:|---:|
| [ATtiny25](tg14-attiny25.tgarden) | PB0/MOSI | GND | 5.0000 | 0.4545 | 0.0125 | 24 |
| [ATtiny45](tg14-attiny45.tgarden) | PB0/MOSI | GND | 5.0000 | 0.4545 | 0.0125 | 24 |
| [ATtiny85](tg14-attiny85.tgarden) | PB0/MOSI | GND | 5.0000 | 0.4545 | 0.0125 | 24 |
| [ATmega48PA](tg14-atmega48pa.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 44 |
| [ATmega88PA](tg14-atmega88pa.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 44 |
| [ATmega168PA](tg14-atmega168pa.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 44 |
| [ATmega328P](tg14-atmega328p.tgarden) | PD2/INT0 | GND | 5.0000 | 0.4545 | 0.0125 | 44 |
| [AT89S51](tg14-at89s51.tgarden) | P1.0 | GND | 5.0000 | 0.4545 | 0.0125 | 56 |
| [AT89S52](tg14-at89s52.tgarden) | P1.0 | GND | 5.0000 | 0.4545 | 0.0125 | 56 |
| [ATmega16A](tg14-atmega16a.tgarden) | PB0/T0 | GND | 5.0000 | 0.4545 | 0.0125 | 56 |
| [ATmega32A](tg14-atmega32a.tgarden) | PB0/T0 | GND | 5.0000 | 0.4545 | 0.0125 | 56 |
| [PIC16F84A](tg14-pic16f84a.tgarden) | RA0 | VSS | 5.0000 | 0.4545 | 0.0125 | 34 |
| [PIC16F874A](tg14-pic16f874a.tgarden) | RA0/AN0 | VSS | 5.0000 | 0.4545 | 0.0125 | 56 |
| [PIC16F877A](tg14-pic16f877a.tgarden) | RA0/AN0 | VSS | 5.0000 | 0.4545 | 0.0125 | 56 |
| [MSP430G2553](tg14-msp430g2553.tgarden) | P1.0/A0 | DVSS | 3.3000 | 0.3000 | 0.0082 | 36 |
| [Raspberry Pi Pico](tg14-raspberry-pi-pico.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
| [Raspberry Pi Pico H](tg14-raspberry-pi-pico-h.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
| [Raspberry Pi Pico W](tg14-raspberry-pi-pico-w.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
| [Raspberry Pi Pico WH](tg14-raspberry-pi-pico-wh.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
| [Raspberry Pi Pico 2](tg14-raspberry-pi-pico-2.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
| [Raspberry Pi Pico 2 W](tg14-raspberry-pi-pico-2-w.tgarden) | GP2 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
| [ESP32-C3-DevKitM-1](tg14-esp32-c3-devkitm-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
| [ESP32-S3-DevKitC-1](tg14-esp32-s3-devkitc-1.tgarden) | IO4 | GND | 3.3000 | 0.3000 | 0.0082 | 14 |
