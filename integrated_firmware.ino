/*

  AdlaWatt — Fully Integrated Firmware (ordinary ESP32)
  =====================================================

  integrated_firmware.ino = latest tested sensor + TFT sketch, with the
  existing BLE provisioning + Supabase telemetry + component reporting merged
  back in. Sensor/TFT logic follows the new tested code; only the Supabase
  wiring and the still-installed relay/fan were re-added.

  Source working features: AdlaWatt sensor + TFT + SD + RTC + Wi-Fi + touch +
  QR + calibration + dashboard + accumulated totals + fan relay + serial.

  Merged provisioning + telemetry:
    * BLE provisioning (Bluedroid)
    * Saved Wi-Fi + monitor_id in NVS
    * Supabase PostgREST PATCH telemetry every 5 s; retry failed sends after 1 s
    * Supabase public.components status RPC
    * BLE + heartbeat prototype uses Supabase publishable key + prototype
      setInsecure(); production should use restricted device credentials + CA.

  BLE contract:
    name: AdlaWatt-AW-01
    service: 6E400001-B5A3-F393-E0A9-E50E24DCCA9E
    RX:      6E400002-B5A3-F393-E0A9-E50E24DCCA9E
    TX:      6E400003-B5A3-F393-E0A9-E50E24DCCA9E
    device_id: AW-01
    device_code: 482913
    JSON: {"device_code":"482913","device_id":"AW-01",
           "wifi_ssid":"...","wifi_password":"...","monitor_id":1234}
    notifications: received,busy,wifi_connected,configured,
                   wifi_failed,wifi_lost,error

  Sensors / hardware:
    ordinary ESP32; two INA228 (solar + load, address 0x40);
    DHT11 = solar panel temp; DHT22 = interior temp;
    DS3231 RTC on the solar I2C bus; ILI9488 480x320 + XPT2046 + SD;
    1-channel 5 V relay on GPIO 33 driving the 5 V DC fan(s);
    no DS18B20, no battery-temperature probe, no inverter INA219.

  Monitoring destinations (temporary, pending schema rename):
    panel DHT11      -> "DHT11 2 Solar Temp" / "... Temp Status"
    interior DHT22   -> "DHT22 Interior Temp" / "... Temp Status"

  Required libraries:
    LovyanGFX, INA228 (Rob Tillaart), DHT sensor library, RTClib,
    ArduinoJson v6/v7, SD, Preferences, WiFi, WiFiClientSecure, HTTPClient,
    built-in BLE. BLE + Wi-Fi + TLS + TFT need the Huge APP partition scheme
    (3 MB app) or linking fails with insufficient flash.

  Local headers already in this folder (NOT MODIFIED):
    AdlaWattLogo.h    (320x144 RGB565 logo)
    AdlaWattQRCode.h  (240x240 RGB565 QR)

  Serial (115200, newline):
    i  status + I2C scan
    c  touch calibration
    x  touch debug
    t2026-12-06 14:30:00   set Philippine time
    status / reconnect / resetconfig   provisioning test commands
    (existing i/c/x/t commands retained; resetconfig erases provisioning only)
*/

#define USE_DS3231 1

#include <Arduino.h>
#include <LovyanGFX.hpp>
#include <SPI.h>
#include <SD.h>
#include <Wire.h>
#include <INA228.h>
#include <DHT.h>
#include <WiFi.h>
#include <Preferences.h>
#include <esp_system.h>
#include <errno.h>
#include <driver/gpio.h>
#include <esp_sntp.h>
#include <time.h>
#include <sys/time.h>
#include <math.h>
#include <string.h>

#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

#if USE_DS3231
#include <RTClib.h>
#endif

#include "AdlaWattLogo.h"
#include "AdlaWattQRCode.h"

// =====================================================================
// PINS — original ordinary ESP32 30-pin map
// =====================================================================
#define TFT_CS     5
#define TFT_RST   14
#define TFT_DC    17
#define TFT_MOSI  23
#define TFT_SCK   18
#define TFT_MISO  19
#define TOUCH_CS  13
#define TOUCH_IRQ -1
#define TOUCH_OFFSET_ROT 0

#define SD_CS     32

#define SDA_SOLAR_PIN   21
#define SCL_SOLAR_PIN   22
#define SDA_BATT_PIN    25
#define SCL_BATT_PIN    26
#define INA228_ADDR     0x40

#define DHT22_PIN       27
#define DHT11_PIN        4

// 5 V relay module still installed: GPIO 33 -> relay IN -> 5 V DC fan(s).
// Relay board is active LOW (LOW = fan ON). Fan supply is separate; only the
// relay control signal connects to the ESP32.
#define FAN_RELAY_PIN        33
#define FAN_RELAY_ACTIVE_LOW 1
#define FAN_ON_TEMP          35.0f   // DHT22 interior at/above -> fan ON
#define FAN_OFF_TEMP         33.0f   // DHT22 interior at/below -> fan OFF
#define FAN_MIN_SWITCH_MS    30000UL // minimum time between state changes

#if (SD_CS == 0 || SD_CS == 1 || SD_CS == 2 || SD_CS == 3 || SD_CS == 12 || SD_CS == 15 || (SD_CS >= 6 && SD_CS <= 11) || SD_CS >= 34)
  #error "SD_CS is on an unsafe or input-only pin. Use 32, 33 or 16."
#endif
#if (SD_CS == TFT_CS || SD_CS == TFT_RST || SD_CS == TFT_DC || SD_CS == TFT_MOSI || SD_CS == TFT_SCK || SD_CS == TFT_MISO || SD_CS == TOUCH_CS || SD_CS == SDA_SOLAR_PIN || SD_CS == SCL_SOLAR_PIN || SD_CS == SDA_BATT_PIN || SD_CS == SCL_BATT_PIN || SD_CS == DHT22_PIN || SD_CS == DHT11_PIN || SD_CS == FAN_RELAY_PIN)
  #error "SD_CS is already used by another device."
#endif

// =====================================================================
// BATTERY / SOLAR / INA228 — original calibration preserved
// =====================================================================
#define SOLAR_SHUNT_OHMS    0.002f
#define SOLAR_MAX_AMPS      20.0f
#define BATT_SHUNT_OHMS     0.00075f
#define BATT_MAX_AMPS       100.0f
float currentCalFactor = 13.0f;

#define VOLT_OFFSET         0.03f
#define WIRE_DROP_R         0.12f

#define BATT_CAPACITY_AH    60.0f
#define BATT_CAPACITY_WH    756.0f
#define BATT_RESERVE_WH     151.2f
#define BATT_USABLE_WH      604.8f
#define MAX_SAFE_BANK_A     20.0f
#define CHARGE_EFFICIENCY   0.985f
#define INVERTER_IDLE_W     11.2f
#define LOAD_DETECT_THRESH  5.0f

#define I2C_FREQ_HZ         100000UL
#define INA_PROBE_MS        2000UL
#define INA_RETRY_MS        5000UL

#define SD_FREQ_HZ           4000000UL
#define SD_CHECK_MS          3000UL
#define SD_RETRY_SLOW_MS     15000UL
#define SD_FAILS_BEFORE_SLOW 3
#define SD_LOG_INTERVAL_MS   10000UL

// =====================================================================
// TOUCH
// =====================================================================
#define TOUCH_DECISION_MS   1000
#define TOUCH_SETTLE_MS     40
#define TOUCH_STABLE_MS     120
#define TOUCH_STABLE_PX     12
#define TOUCH_MIN_PRESS_MS  30
#define TOUCH_RELEASE_MS    40
#define TOUCH_COOLDOWN_MS   120
#define CENTER_ZONE_PCT     110
#define DEL_REPEAT_DELAY    500
#define DEL_REPEAT_MS       90

// =====================================================================
// SUPABASE + BLE + HEARTBEAT
// =====================================================================
static const char* SUPABASE_URL =
    "https://nxdabgvbwunyeffzrzta.supabase.co";
static const char* SUPABASE_TABLE = "monitoring";
static const char* SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_YiGbcekZEnaKnf-FeOFBkQ_mDEBe-wW";

static const char* DEVICE_ID = "AW-01";
static const char* DEVICE_CODE = "482913";
static const char* BLE_NAME = "AdlaWatt-AW-01";

#define BLE_SERVICE_UUID "6E400001-B5A3-F393-E0A9-E50E24DCCA9E"
#define BLE_RX_UUID      "6E400002-B5A3-F393-E0A9-E50E24DCCA9E"
#define BLE_TX_UUID      "6E400003-B5A3-F393-E0A9-E50E24DCCA9E"

static const size_t RX_BUFFER_SIZE = 1024;
static const uint32_t WIFI_CONNECT_TIMEOUT_MS = 20000;
static const uint32_t WIFI_RETRY_INTERVAL_MS = 10000;
static const uint32_t WIFI_LOST_NOTIFY_INTERVAL_MS = 30000;

static const unsigned long HEARTBEAT_INTERVAL_MS = 5000UL;
static const unsigned long HEARTBEAT_RETRY_INTERVAL_MS = 1000UL;
static const unsigned long HEARTBEAT_HTTP_TIMEOUT_MS = 5000UL;
static const unsigned long COMPONENT_STATUS_INTERVAL_MS = 30000UL;

static const float SOLAR_RATED_W = 100.0f;
static const float SOLAR_TIMER_MIN_W = 1.0f;
static const unsigned long RAPID_RISE_WINDOW_MS = 600000UL;
static const float RAPID_RISE_DELTA_C = 5.0f;

// Temporary DB destinations; one edit switches these when schema changes.
static const char* PANEL_TEMP_COLUMN = "DHT11 2 Solar Temp";
static const char* PANEL_TEMP_STATUS_COLUMN = "DHT11 2 Solar Temp Status";
static const char* INTERIOR_TEMP_COLUMN = "DHT22 Interior Temp";
static const char* INTERIOR_TEMP_STATUS_COLUMN = "DHT22 Interior Temp Status";

static const char* TEMP_STATUS_NOMINAL = "Nominal";
static const char* TEMP_STATUS_ELEVATED = "Elevated";
static const char* TEMP_STATUS_HIGH = "High";
static const char* TEMP_STATUS_CRITICAL = "Critical";
static const char* TEMP_STATUS_RAPID_RISE = "Critical (rapid rise)";
static const char* TEMP_STATUS_SENSOR_FAULT = "Critical (sensor fault)";

// =====================================================================
// COLORS + UI
// =====================================================================
#define BLACK     0x0000
#define WHITE     0xFFFF
#define BLUE      0x001F
#define DARKBLUE  0x10A3
#define CARD_BG   0x0861
#define CYAN      0x07FF
#define GREEN     0x07E0
#define RED       0xF800
#define ORANGE    0xFD20
#define GRAY      0x8410
#define DARKGRAY  0x3186
#define YELLOW    0xFFE0

#define LOGO_GREEN    0x06E3
#define LOGO_DKGREEN  0x0480
#define LOGO_YELLOW   0xFE60
#define LOGO_GREY     0xDEFB

#define DAY_START_HOUR    6
#define NIGHT_START_HOUR  17
#define RGB565C(r, g, b) ((uint16_t)((((r) & 0xF8) << 8) | (((g) & 0xFC) << 3) | (((b) & 0xF8) >> 3)))
#define HDR_ACCENT   RGB565C(251, 185, 19)
#define HDR_SUB      RGB565C(215, 238, 226)
#define HDR_OK       RGB565C(190, 255, 205)
#define HDR_BAD      RGB565C(255, 205, 90)
#define HDR_BTN_TXT  RGB565C(30, 30, 20)

uint16_t COL_BG, COL_CARD, COL_BORDER, COL_LABEL, COL_TEXT;
uint16_t COL_TEAL, COL_GOLD, COL_SKY, COL_OKGRN, COL_WARN, COL_BAD;
uint16_t COL_HDR, COL_BTN, COL_ON_ACCENT, COL_KEY, COL_KEY_BORDER, COL_KEY_ALT, COL_INPUT_BG;
bool nightMode = false;

void applyTheme(bool night) {
  nightMode = night;
  if (night) {
    COL_BG=RGB565C(16,20,18); COL_CARD=RGB565C(28,36,32); COL_BORDER=RGB565C(40,160,105);
    COL_LABEL=RGB565C(160,172,166); COL_TEXT=RGB565C(240,244,240); COL_TEAL=RGB565C(70,210,150);
    COL_GOLD=RGB565C(251,185,19); COL_SKY=RGB565C(120,185,240); COL_OKGRN=RGB565C(70,220,120);
    COL_WARN=RGB565C(255,150,40); COL_BAD=RGB565C(255,90,90); COL_HDR=RGB565C(2,84,58);
    COL_BTN=RGB565C(6,96,64); COL_ON_ACCENT=BLACK; COL_KEY=RGB565C(38,50,44);
    COL_KEY_BORDER=RGB565C(60,110,88); COL_KEY_ALT=RGB565C(20,60,44); COL_INPUT_BG=RGB565C(12,16,14);
  } else {
    COL_BG=RGB565C(240,234,218); COL_CARD=WHITE; COL_BORDER=RGB565C(10,122,80);
    COL_LABEL=RGB565C(100,100,96); COL_TEXT=RGB565C(28,28,28); COL_TEAL=RGB565C(6,118,78);
    COL_GOLD=RGB565C(176,106,0); COL_SKY=RGB565C(0,100,170); COL_OKGRN=RGB565C(22,140,70);
    COL_WARN=RGB565C(217,119,6); COL_BAD=RGB565C(220,38,38); COL_HDR=RGB565C(3,128,86);
    COL_BTN=RGB565C(14,122,78); COL_ON_ACCENT=WHITE; COL_KEY=WHITE; COL_KEY_BORDER=RGB565C(10,122,80);
    COL_KEY_ALT=RGB565C(221,240,228); COL_INPUT_BG=WHITE;
  }
}

// =====================================================================
// DISPLAY + SENSORS
// =====================================================================
class LGFX : public lgfx::LGFX_Device {
  lgfx::Bus_SPI bus;
  lgfx::Panel_ILI9488 panel;
  lgfx::Touch_XPT2046 touch;

public:
  LGFX() {
    auto b = bus.config();
    b.spi_host=VSPI_HOST; b.spi_mode=0; b.freq_write=27000000; b.freq_read=16000000;
    b.spi_3wire=false; b.use_lock=true; b.dma_channel=0;
    b.pin_sclk=TFT_SCK; b.pin_mosi=TFT_MOSI; b.pin_miso=TFT_MISO; b.pin_dc=TFT_DC;
    bus.config(b);

    auto p=panel.config();
    p.pin_cs=TFT_CS; p.pin_rst=TFT_RST; p.pin_busy=-1; p.memory_width=320; p.memory_height=480;
    p.panel_width=320; p.panel_height=480; p.offset_x=0; p.offset_y=0; p.invert=false; p.rgb_order=false; p.dlen_16bit=false;
    panel.config(p); panel.setBus(&bus);

    auto t=touch.config();
    t.x_min=300; t.x_max=3900; t.y_min=200; t.y_max=3700; t.pin_int=TOUCH_IRQ; t.bus_shared=true;
    t.offset_rotation=TOUCH_OFFSET_ROT; t.spi_host=VSPI_HOST; t.freq=1000000;
    t.pin_sclk=TFT_SCK; t.pin_mosi=TFT_MOSI; t.pin_miso=TFT_MISO; t.pin_cs=TOUCH_CS;
    touch.config(t); panel.setTouch(&touch); setPanel(&panel);
  }
};

LGFX tft;
INA228 inaSolar(INA228_ADDR, &Wire);
INA228 inaBatt(INA228_ADDR, &Wire1);
DHT dht22(DHT22_PIN, DHT22);
DHT dht11(DHT11_PIN, DHT11);
Preferences prefs;

// =====================================================================
// TELEMETRY STATE
// =====================================================================
enum ScreenMode { SCREEN_DASHBOARD=0, SCREEN_QR, SCREEN_WIFI_LIST, SCREEN_WIFI_KEYBOARD };
ScreenMode currentScreen = SCREEN_DASHBOARD;

bool solarReady=false, battReady=false, tftReady=false;
float solar_V=0, solar_A=0, solar_W=0, solarToday_Wh=0;
float batt_V=0, batt_A=0, total_W=0, netAppliance_W=0, loadToday_Wh=0;
float remaining_Ah=60, soc_pct=100;
const char* systemState="SYSTEM OFF";

float d22_Temp=NAN, d22_Hum=NAN;
float d11_Temp=NAN, d11_Hum=NAN;
bool panelTempValid=false, interiorTempValid=false;
String panelTempStatus=TEMP_STATUS_SENSOR_FAULT;
String interiorTempStatus=TEMP_STATUS_SENSOR_FAULT;
String lastSampleTimestamp="";

float cumulativeEnergyInputWh=0, cumulativeEnergyOutputWh=0;
uint32_t solarTimerSeconds=0;       // accumulated seconds with solar_W > 1 W; reset at midnight

// Rapid-rise ring buffers. Fixed storage; no heap allocation per reading.
#define RAPID_RISE_SAMPLES 320
struct RapidRiseSample { unsigned long atMs; float temp; bool used; };
struct RapidRiseTracker {
  RapidRiseSample samples[RAPID_RISE_SAMPLES];
  int head=0;
  // Records one valid reading and reports +5 C inside the 10-minute window.
  // Implemented as a member so no forward declaration is needed.
  bool update(float currentTemp){
    unsigned long now=millis(); float minimum=currentTemp;
    for(int i=0;i<RAPID_RISE_SAMPLES;i++){
      RapidRiseSample &s=samples[i];
      if(!s.used)continue;
      unsigned long age=now-s.atMs;
      if(age>RAPID_RISE_WINDOW_MS){s.used=false;continue;}
      if(s.temp<minimum)minimum=s.temp;
    }
    bool triggered=(currentTemp-minimum)>=RAPID_RISE_DELTA_C;
    int slot=head; head=(head+1)%RAPID_RISE_SAMPLES;
    samples[slot].atMs=now; samples[slot].temp=currentTemp; samples[slot].used=true;
    return triggered;
  }
};
RapidRiseTracker panelRapidRise;
RapidRiseTracker interiorRapidRise;

// SD
bool sdReady=false;
uint32_t sdRows=0, bootCount=0;
uint8_t sdFailCount=0, sdMissCount=0, sdWriteFail=0;
unsigned long sdHoldUntil=0, lastSdCheckMs=0, lastSdLogMs=0;

unsigned long lastReadMillis=0, lastSaveMillis=0, idleStartMillis=0;
uint8_t loopTick=0;

// I2C health
uint8_t solarMiss=0, battMiss=0, solarRetries=0, battRetries=0;
unsigned long lastInaProbeMs=0, lastSolarRetryMs=0, lastBattRetryMs=0;

// Touch debug
bool touchDebug=false;

// =====================================================================
// BLE PROVISIONING + SHARED WI-FI STATE
// =====================================================================
BLEServer* bleServer=nullptr;
BLECharacteristic* txCharacteristic=nullptr;
BLECharacteristic* rxCharacteristic=nullptr;

volatile bool bleClientConnected=false;
volatile bool bleClientJustDisconnected=false;
volatile bool configPayloadReady=false;
volatile bool wifiWasConnected=false;
volatile bool wifiLostNotificationSent=false;
volatile bool provisioningInProgress=false;

bool hasEverWifiConnected=false;
bool hasSavedConfig=false;

String rxBuffer;
String completedPayload;
String configuredSSID;
String configuredPassword;
uint32_t configuredMonitorId=0;

// Existing touch Wi-Fi + BLE shared saved credentials
#define MAX_WIFI_LIST 5
String wifiSSIDs[MAX_WIFI_LIST];
int wifiRSSIs[MAX_WIFI_LIST];
bool wifiOpen[MAX_WIFI_LIST];
int wifiCount=0;

String selectedSSID="";
bool selectedOpen=false;
String typedPassword="";
String kbBanner="";

String savedSsid="";
String savedPass="";
bool wifiHaveSaved=false;
bool wifiConnecting=false;
bool wifiNeedPassword=false;
bool wifiBusy=false;
uint8_t authFailCount=0;
unsigned long wifiConnectStart=0, wifiNextAttempt=0, lastWiFiRetry=0, lastWiFiLostNotify=0;

int kbMode=0;       // 0 letters, 1 symbols page 1, 2 symbols page 2
int shiftState=0;   // 0 off, 1 next letter, 2 caps lock
bool pwVisible=true;
unsigned long lastShiftTap=0;

const char* kbNumRow="1234567890";
const char* kbLetters[3]={"qwertyuiop","asdfghjkl","zxcvbnm"};
const char* kbSym[2][3]={
  {"@#$_&-+()/","*\"':;!?%=","~`|<>^\\"},
  {"[]{}#%^*+=","_\\|~<>$&@","!?'\":;/"}
};

#define KB_Y0 84
#define KB_PITCH_Y 46
#define KB_KEY_W 44
#define KB_KEY_H 41
#define KB_PITCH_X 47

// BLE heartbeat timing
unsigned long lastHeartbeatTime=0, lastHeartbeatAttemptTime=0;
bool lastHeartbeatSucceeded=false;

volatile bool evAuthFail=false;
volatile uint8_t evLastReason=0;

// =====================================================================
// TOUCH REGISTRY
// =====================================================================
enum ButtonId {
  BTN_NONE=-1,
  BTN_DASH_WIFI=1, BTN_DASH_QR=3, BTN_QR_ANY=4,
  BTN_LIST_BACK=5, BTN_LIST_REFRESH=6, BTN_LIST_DISCONNECT=7,
  BTN_NET_BASE=100,
  BTN_KB_CHAR_BASE=200,
  BTN_KB_SHIFT=300, BTN_KB_DEL, BTN_KB_MODE, BTN_KB_COMMA,
  BTN_KB_SPACE, BTN_KB_PERIOD, BTN_KB_CONNECT, BTN_KB_CANCEL, BTN_KB_SHOWHIDE
};

#define MAX_BTNS 72
struct TouchBtn { int16_t x,y,w,h,id; bool full; };
TouchBtn btns[MAX_BTNS];
int btnCount=0;
uint32_t btnEpoch=0;

void btnClear(){ btnCount=0; btnEpoch++; }
void btnAdd(int x,int y,int w,int h,int id){
  if(btnCount>=MAX_BTNS) return;
  btns[btnCount].x=x; btns[btnCount].y=y; btns[btnCount].w=w; btns[btnCount].h=h; btns[btnCount].id=id; btns[btnCount].full=false; btnCount++;
}
void btnAddFull(int x,int y,int w,int h,int id){
  if(btnCount>=MAX_BTNS) return;
  btns[btnCount].x=x; btns[btnCount].y=y; btns[btnCount].w=w; btns[btnCount].h=h; btns[btnCount].id=id; btns[btnCount].full=true; btnCount++;
}

// =====================================================================
// BOOT ANIMATION + LOG
// =====================================================================
const int SCREEN_W=480, SCREEN_H=320;
// AdlaWattLogo.h holds a plain 320x144 RGB565 bitmap (no RLE metadata).
const int LOGO_W=320, LOGO_H=144;
const int LOGO_X=(SCREEN_W-LOGO_W)/2, LOGO_Y=36;

#define BOOT_STEPS 12
#define BOOT_LINES 3
const int LOG_Y=234, LOG_LH=18, BAR_W=260, BAR_H=12, BAR_X=(SCREEN_W-BAR_W)/2, BAR_Y=298;
enum BootState { BL_INFO=0, BL_OK=1, BL_WARN=2 };
String bootLines[BOOT_LINES]; uint16_t bootCols[BOOT_LINES]; int bootStep=0;

void drawLogoRows(int y0,int y1){
  if(y0<0)y0=0; if(y1>LOGO_H)y1=LOGO_H; if(y1<=y0)return;
  tft.startWrite();
  tft.pushImage(LOGO_X,LOGO_Y+y0,LOGO_W,y1-y0,&AdlaWattLogo[(size_t)y0*LOGO_W]);
  tft.endWrite();
}
void drawSparkle(int x,int y,int r,uint16_t col){
  tft.drawFastHLine(x-r,y,2*r+1,col); tft.drawFastVLine(x,y-r,2*r+1,col); int d=r/2+1;
  tft.drawLine(x-d,y-d,x+d,y+d,col); tft.drawLine(x-d,y+d,x+d,y-d,col);
}
void drawBootBar(){
  int inner=BAR_W-4; int w=inner*constrain(bootStep,0,BOOT_STEPS)/BOOT_STEPS; if(w<=0)return;
  if(w<8)tft.fillRect(BAR_X+2,BAR_Y+2,w,BAR_H-4,LOGO_GREEN); else tft.fillRoundRect(BAR_X+2,BAR_Y+2,w,BAR_H-4,3,LOGO_GREEN);
}
void drawBootLog(){
  tft.fillRect(20,LOG_Y,440,LOG_LH*BOOT_LINES,WHITE); tft.setFont(&fonts::Font2); tft.setTextSize(1);
  for(int i=0;i<BOOT_LINES;i++){ if(bootLines[i].length()==0)continue; tft.setTextColor(bootCols[i]); tft.drawString(bootLines[i].c_str(),30,LOG_Y+i*LOG_LH); }
}
void bootLog(const char* msg,uint8_t state=BL_OK,bool advance=true){
  const char* tag=state==BL_OK?"[OK]  ":(state==BL_WARN?"[!]   ":"[..]  ");
  uint16_t col=state==BL_OK?LOGO_DKGREEN:(state==BL_WARN?RGB565C(200,70,0):DARKGRAY);
  Serial.printf("[BOOT] %s%s\n",tag,msg);
  for(int i=0;i<BOOT_LINES-1;i++){bootLines[i]=bootLines[i+1];bootCols[i]=bootCols[i+1];}
  bootLines[BOOT_LINES-1]=String(tag)+msg; bootCols[BOOT_LINES-1]=col; drawBootLog();
  if(advance){bootStep++;drawBootBar();} delay(150);
}
void playWelcomeAnimation(){
  tft.fillScreen(WHITE); int mid=LOGO_H/2,top=mid,bot=mid;
  for(int r=4;r<=mid+4;r+=4){int nt=max(0,mid-r);int nb=min(LOGO_H,mid+r);drawLogoRows(nt,top);drawLogoRows(bot,nb);top=nt;bot=nb;delay(6);}
  const int sx[]={40,440,55,428}; const int sy[]={LOGO_Y+30,LOGO_Y+20,LOGO_Y+120,LOGO_Y+110};
  for(int i=0;i<4;i++){for(int r=2;r<=10;r+=2){drawSparkle(sx[i],sy[i],r,LOGO_YELLOW);delay(15);} tft.fillRect(sx[i]-12,sy[i]-12,25,25,WHITE);}
  const char* msg="Welcome to AdlaWatt"; tft.setFont(&fonts::FreeSansBold18pt7b); tft.setTextSize(1); tft.setTextColor(LOGO_DKGREEN,WHITE);
  int fullW=tft.textWidth(msg); int tx=(SCREEN_W-fullW)/2,ty=LOGO_Y+LOGO_H+16; char buf[32]; size_t n=strlen(msg);
  for(size_t i=1;i<=n;i++){memcpy(buf,msg,i);buf[i]='\0';tft.drawString(buf,tx,ty);delay(45);}
  tft.drawRoundRect(BAR_X,BAR_Y,BAR_W,BAR_H,6,LOGO_GREY); for(int i=0;i<BOOT_LINES;i++)bootLines[i]=""; bootStep=0;
  tft.setFont(&fonts::Font0); tft.setTextSize(1); tft.setTextColor(WHITE);
}

// =====================================================================
// BATTERY TABLE — complete supplied INA228 12 V table (not truncated)
// =====================================================================
struct BatterySocPoint { float voltage; float soc; float wattHours; };
// Descending voltage. Remaining energy in source = soc * 7.56 Wh / 100.
static const BatterySocPoint BATTERY_SOC_TABLE[] = {
  {12.60f,100,756.0f},{12.58f,99,748.4f},{12.56f,98,740.9f},{12.54f,97,733.3f},{12.52f,96,725.8f},
  {12.50f,95,718.2f},{12.48f,94,710.6f},{12.46f,93,703.1f},{12.44f,92,695.5f},{12.42f,91,688.0f},
  {12.40f,90,680.4f},{12.38f,89,672.8f},{12.36f,88,665.3f},{12.34f,87,657.7f},{12.32f,86,650.2f},
  {12.30f,85,642.6f},{12.28f,84,635.0f},{12.26f,83,627.5f},{12.24f,82,619.9f},{12.22f,81,612.4f},
  {12.20f,80,604.8f},{12.17f,79,597.2f},{12.14f,78,589.7f},{12.11f,77,582.1f},{12.08f,76,574.6f},
  {12.05f,75,567.0f},{12.02f,74,559.4f},{11.99f,73,551.9f},{11.96f,72,544.3f},{11.93f,71,536.8f},
  {11.90f,70,529.2f},{11.87f,69,521.6f},{11.84f,68,514.1f},{11.81f,67,506.5f},{11.78f,66,499.0f},
  {11.75f,65,491.4f},{11.72f,64,483.8f},{11.69f,63,476.3f},{11.66f,62,468.7f},{11.63f,61,461.2f},
  {11.60f,60,453.6f},{11.58f,59,446.0f},{11.56f,58,438.5f},{11.54f,57,430.9f},{11.52f,56,423.4f},
  {11.50f,55,415.8f},{11.48f,54,408.2f},{11.46f,53,400.7f},{11.44f,52,393.1f},{11.42f,51,385.6f},
  {11.40f,50,378.0f},{11.38f,49,370.4f},{11.36f,48,362.9f},{11.34f,47,355.3f},{11.32f,46,347.8f},
  {11.30f,45,340.2f},{11.28f,44,332.6f},{11.26f,43,325.1f},{11.24f,42,317.5f},{11.22f,41,310.0f},
  {11.20f,40,302.4f},{11.18f,39,294.8f},{11.16f,38,287.3f},{11.14f,37,279.7f},{11.12f,36,272.2f},
  {11.10f,35,264.6f},{11.08f,34,257.0f},{11.06f,33,249.5f},{11.04f,32,241.9f},{11.02f,31,234.4f},
  {11.00f,30,226.8f},{10.98f,29,219.2f},{10.96f,28,211.7f},{10.94f,27,204.1f},{10.92f,26,196.6f},
  {10.90f,25,189.0f},{10.88f,24,181.4f},{10.86f,23,173.9f},{10.84f,22,166.3f},{10.82f,21,158.8f},
  {10.80f,20,151.2f},{10.77f,19,143.6f},{10.74f,18,136.1f},{10.71f,17,128.5f},{10.68f,16,121.0f},
  {10.65f,15,113.4f},{10.62f,14,105.8f},{10.59f,13,98.3f},{10.56f,12,90.7f},{10.53f,11,83.2f},
  {10.50f,10,75.6f},{10.35f,9,68.0f},{10.20f,8,60.5f},{10.05f,7,52.9f},{9.90f,6,45.4f},
  {9.75f,5,37.8f},{9.60f,4,30.2f},{9.45f,3,22.7f},{9.30f,2,15.1f},{9.15f,1,7.6f},{9.00f,0,0.0f}
};
static const int BATTERY_SOC_TABLE_LEN=(int)(sizeof(BATTERY_SOC_TABLE)/sizeof(BATTERY_SOC_TABLE[0]));

float clampf(float v,float lo,float hi){return v<lo?lo:(v>hi?hi:v);}
int clampi(int v,int lo,int hi){return v<lo?lo:(v>hi?hi:v);}

// Returns percentage + remaining Wh; caller verifies voltage is finite.
void batteryFromVoltage(float voltage,float &percentage,float &wattHours){
  if(voltage>=BATTERY_SOC_TABLE[0].voltage){percentage=100;wattHours=BATT_CAPACITY_WH;return;}
  if(voltage<=BATTERY_SOC_TABLE[BATTERY_SOC_TABLE_LEN-1].voltage){percentage=0;wattHours=0;return;}
  for(int i=0;i<BATTERY_SOC_TABLE_LEN-1;i++){
    const BatterySocPoint hi=BATTERY_SOC_TABLE[i];
    const BatterySocPoint lo=BATTERY_SOC_TABLE[i+1];
    if(voltage<=hi.voltage && voltage>=lo.voltage){
      float fraction=(voltage-lo.voltage)/(hi.voltage-lo.voltage);
      percentage=lo.soc+fraction*(hi.soc-lo.soc);
      wattHours=lo.wattHours+fraction*(hi.wattHours-lo.wattHours);
      percentage=clampf(percentage,0,100); wattHours=clampf(wattHours,0,BATT_CAPACITY_WH); return;
    }
  }
  percentage=0; wattHours=0;
}

// Original local voltage->Ah fallback retained; DB uses supplied voltage table.
float voltageToAh(float v){
  if(v>=12.55)return BATT_CAPACITY_AH; if(v<=8.50)return 0; float pct=0;
  if(v>=11.80)pct=70+((v-11.80)/(12.55-11.80))*30; else if(v>=10.80)pct=20+((v-10.80)/(11.80-10.80))*50; else pct=((v-8.50)/(10.80-8.50))*20;
  return (clampf(pct,0,100)/100.0f)*BATT_CAPACITY_AH;
}

// =====================================================================
// TEMPERATURE CLASSIFICATION + RAPID RISE
// =====================================================================
bool validTemperatureReading(float t){ return !isnan(t) && isfinite(t) && t>=0.0f && t<=50.0f; }

const char* classifyPanelTemperature(float temp,bool valid){
  if(!valid || !validTemperatureReading(temp))return TEMP_STATUS_SENSOR_FAULT;
  bool rise=panelRapidRise.update(temp);
  if(rise)return TEMP_STATUS_RAPID_RISE;
  if(temp>=50.0f)return TEMP_STATUS_CRITICAL;
  if(temp>=45.0f)return TEMP_STATUS_HIGH;
  if(temp>=40.0f)return TEMP_STATUS_ELEVATED;
  return TEMP_STATUS_NOMINAL;
}

const char* classifyInteriorTemperature(float temp,bool valid){
  if(!valid || !validTemperatureReading(temp))return TEMP_STATUS_SENSOR_FAULT;
  bool rise=interiorRapidRise.update(temp);
  if(rise)return TEMP_STATUS_RAPID_RISE;
  if(temp>=45.0f)return TEMP_STATUS_CRITICAL;
  if(temp>=40.0f)return TEMP_STATUS_HIGH;
  if(temp>=35.0f)return TEMP_STATUS_ELEVATED;
  return TEMP_STATUS_NOMINAL;
}

void readDHTSensors(){
  float h22=dht22.readHumidity(); float t22=dht22.readTemperature();
  bool t22Valid=validTemperatureReading(t22); interiorTempValid=t22Valid;
  if(t22Valid)d22_Temp=t22;else d22_Temp=NAN;
  d22_Hum=(!isnan(h22)&&isfinite(h22)&&h22>=0&&h22<=100)?h22:NAN;
  interiorTempStatus=classifyInteriorTemperature(t22,t22Valid);

  float h11=dht11.readHumidity(); float t11=dht11.readTemperature();
  bool t11Valid=validTemperatureReading(t11); panelTempValid=t11Valid;
  if(t11Valid)d11_Temp=t11;else d11_Temp=NAN;
  d11_Hum=(!isnan(h11)&&isfinite(h11)&&h11>=0&&h11<=100)?h11:NAN;
  panelTempStatus=classifyPanelTemperature(t11,t11Valid);
}

// =====================================================================
// FAN RELAY (still installed: 1-channel 5 V relay -> 5 V DC fan)
// =====================================================================
bool fansOn=false;
bool relayModuleConnected=false;
unsigned long lastFanSwitchMs=0;

void fanWrite(bool on){
  fansOn=on;
  digitalWrite(FAN_RELAY_PIN,(on!=(bool)FAN_RELAY_ACTIVE_LOW)?HIGH:LOW);
}

void initFanRelay(){
  // Pre-drive the OFF level before enabling the output (no boot glitch).
  digitalWrite(FAN_RELAY_PIN,FAN_RELAY_ACTIVE_LOW?HIGH:LOW);
  pinMode(FAN_RELAY_PIN,OUTPUT);
  fanWrite(false);
  relayModuleConnected=true;
  Serial.printf("[FAN] relay on GPIO %d ready (active %s, ON %.1f C / OFF %.1f C).\n",
                FAN_RELAY_PIN,FAN_RELAY_ACTIVE_LOW?"LOW":"HIGH",FAN_ON_TEMP,FAN_OFF_TEMP);
}

// Interior DHT22 hysteresis. An invalid reading leaves the relay in its
// current state, matching the tested sensor code.
void updateFanControl(float tempC,bool readingValid){
  if(!readingValid||isnan(tempC)||!isfinite(tempC))return;
  bool shouldRun=fansOn;
  if(!fansOn&&tempC>=FAN_ON_TEMP)shouldRun=true;
  else if(fansOn&&tempC<=FAN_OFF_TEMP)shouldRun=false;
  if(shouldRun==fansOn)return;
  unsigned long now=millis();
  if(lastFanSwitchMs!=0&&now-lastFanSwitchMs<FAN_MIN_SWITCH_MS)return;
  fanWrite(shouldRun);
  lastFanSwitchMs=now;
  Serial.printf("[FAN] %s at %.1f C\n",shouldRun?"ON":"OFF",tempC);
}

// =====================================================================
// TOUCH
// =====================================================================
unsigned long tCooldownUntil=0;
float tcal[6]={1,0,0,0,1,0}; bool tcalValid=false;

bool readTouch(uint16_t &x,uint16_t &y){
  uint16_t rx=0,ry=0; if(!tft.getTouchRaw(&rx,&ry))return false;
  if(!tcalValid){x=rx;y=ry;return true;}
  float fx=tcal[0]*rx+tcal[1]*ry+tcal[2]; float fy=tcal[3]*rx+tcal[4]*ry+tcal[5];
  int ix=(int)(fx+0.5f),iy=(int)(fy+0.5f); x=(uint16_t)constrain(ix,0,479); y=(uint16_t)constrain(iy,0,319); return true;
}

// =====================================================================
// TIME — PHILIPPINES UTC+8 + DS3231 + NTP
// =====================================================================
volatile bool ntpJustSynced=false; bool rtcReady=false; bool ntpWiFiWasConnected=false; int32_t dayId=0;
#if USE_DS3231
RTC_DS3231 rtc;
#endif

void onNtpSync(struct timeval *tv){ntpJustSynced=true;}
bool getLocalTimeSafe(struct tm *out){time_t now=time(nullptr);if(now<1735689600)return false;localtime_r(&now,out);return true;}
int32_t currentDayId(){struct tm t;if(!getLocalTimeSafe(&t))return 0;return (int32_t)(t.tm_year+1900)*10000+(t.tm_mon+1)*100+t.tm_mday;}

void startNtp(){sntp_set_time_sync_notification_cb(onNtpSync);configTzTime("PST-8","pool.ntp.org","time.google.com","time.cloudflare.com");}
void handleTimeSources(){
  bool conn=WiFi.status()==WL_CONNECTED;
  if(conn&&!ntpWiFiWasConnected)startNtp();
  ntpWiFiWasConnected=conn;
  if(ntpJustSynced){
    ntpJustSynced=false; Serial.println("[TIME] Synced from internet (NTP)");
#if USE_DS3231
    if(rtcReady){rtc.adjust(DateTime((uint32_t)time(nullptr)));Serial.println("[TIME] DS3231 updated from internet time");}
#endif
  }
}

String getISOTimePH(){
  struct tm timeinfo; if(!getLocalTime(&timeinfo,1000))return ""; char buf[32];
  strftime(buf,sizeof(buf),"%Y-%m-%dT%H:%M:%S",&timeinfo); return String(buf)+"+08:00";
}

void setClockLocal(int Y,int M,int D,int h,int m,int s){
  struct tm t={};t.tm_year=Y-1900;t.tm_mon=M-1;t.tm_mday=D;t.tm_hour=h;t.tm_min=m;t.tm_sec=s;t.tm_isdst=0;
  time_t e=mktime(&t);struct timeval tv={e,0};settimeofday(&tv,nullptr);
#if USE_DS3231
  if(rtcReady)rtc.adjust(DateTime((uint32_t)e));
#endif
  Serial.printf("[TIME] clock set %04d-%02d-%02d %02d:%02d:%02d PH\n",Y,M,D,h,m,s);
}

void saveTotals(){
  prefs.putFloat("sol_wh",solarToday_Wh); prefs.putFloat("ld_wh",loadToday_Wh); prefs.putInt("day_id",dayId);
  prefs.putFloat("cum_in",cumulativeEnergyInputWh); prefs.putFloat("cum_out",cumulativeEnergyOutputWh); prefs.putUInt("solar_sec",solarTimerSeconds);
}

// =====================================================================
// BLE PROVISIONING
// =====================================================================
void sendStatus(const char* statusToken){
  if(!bleClientConnected||txCharacteristic==nullptr)return;
  txCharacteristic->setValue((uint8_t*)statusToken,strlen(statusToken)); txCharacteristic->notify();
  Serial.print("BLE status: ");Serial.println(statusToken);
}

class AWServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* server) override {bleClientConnected=true;bleClientJustDisconnected=false;Serial.println("BLE client connected.");}
  void onDisconnect(BLEServer* server) override {bleClientConnected=false;bleClientJustDisconnected=true;rxBuffer="";Serial.println("BLE client disconnected.");BLEDevice::startAdvertising();}
};

bool jsonObjectComplete(const String& data){
  bool inString=false,escaped=false,started=false; int depth=0;
  for(size_t i=0;i<data.length();i++){
    char c=data[i];
    if(inString){if(escaped)escaped=false;else if(c=='\\')escaped=true;else if(c=='"')inString=false;continue;}
    if(c=='"'){inString=true;continue;} if(c=='{'){depth++;started=true;} else if(c=='}'){if(depth>0)depth--;if(started&&depth==0)return true;}
  }
  return false;
}

class AWRXCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* characteristic) override {
    String incoming=characteristic->getValue().c_str(); if(incoming.length()==0)return;
    if(configPayloadReady||provisioningInProgress)return;
    if(rxBuffer.length()+incoming.length()>RX_BUFFER_SIZE){rxBuffer="";Serial.println("BLE RX rejected: payload exceeded buffer limit.");return;}
    rxBuffer+=incoming;
    if(jsonObjectComplete(rxBuffer)){completedPayload=rxBuffer;rxBuffer="";configPayloadReady=true;}
  }
};

void loadSavedConfig(){
  String savedDeviceId=prefs.getString("device_id",DEVICE_ID);
  savedSsid=prefs.getString("wifi_ssid",""); savedPass=prefs.getString("wifi_pass",""); configuredMonitorId=prefs.getUInt("monitor_id",0);
  configuredSSID=savedSsid; configuredPassword=savedPass;
  bool deviceMatch=(savedDeviceId==DEVICE_ID); wifiHaveSaved=(savedSsid.length()>0&&deviceMatch); hasSavedConfig=(wifiHaveSaved&&configuredMonitorId>0);
  if(!deviceMatch){Serial.println("Saved device identity did not match; provisioning ignored.");}
  Serial.print("Provisioned monitor ID: ");Serial.println(configuredMonitorId); Serial.print("Saved Wi-Fi: ");Serial.println(wifiHaveSaved?"yes":"no");
}

bool saveConfigToNVS(const String& ssid,const String& password,uint32_t monitorId){
  // Write + read back only provisioning keys. Do not clear shared calibration/totals.
  prefs.putString("wifi_ssid",ssid); prefs.putString("wifi_pass",password); prefs.putUInt("monitor_id",monitorId); prefs.putString("device_id",DEVICE_ID);
  bool ssidOK=prefs.getString("wifi_ssid","")==ssid; bool passwordOK=prefs.getString("wifi_pass","")==password;
  bool monitorOK=prefs.getUInt("monitor_id",0)==monitorId; bool deviceOK=prefs.getString("device_id","")==DEVICE_ID;
  Serial.printf("NVS read-back: ssid=%s password=%s monitor_id=%s device_id=%s\n",ssidOK?"PASS":"FAIL",passwordOK?"PASS":"FAIL",monitorOK?"PASS":"FAIL",deviceOK?"PASS":"FAIL");
  return ssidOK&&passwordOK&&monitorOK&&deviceOK;
}

bool rollbackNVSAfterFailedSave(){
  bool ok=true;
  if(wifiHaveSaved){ok&=prefs.putString("wifi_ssid",savedSsid)>0;ok&=prefs.putString("wifi_pass",savedPass)>=0;ok&=prefs.putUInt("monitor_id",configuredMonitorId)>0;}
  else {prefs.remove("wifi_ssid");prefs.remove("wifi_pass");prefs.remove("monitor_id");ok=true;}
  prefs.putString("device_id",DEVICE_ID);
  // Verify actual read-back, not only put return counts.
  bool readOK=prefs.getString("wifi_ssid","")==(wifiHaveSaved?savedSsid:"");
  if(wifiHaveSaved){readOK&=prefs.getString("wifi_pass","")==savedPass;readOK&=prefs.getUInt("monitor_id",0)==configuredMonitorId;} else {readOK&=prefs.getString("wifi_pass","").length()==0;readOK&=prefs.getUInt("monitor_id",0)==0;}
  readOK&=prefs.getString("device_id","")==DEVICE_ID; Serial.println(readOK?"NVS rollback verified":"NVS rollback FAILED"); return ok&&readOK;
}

void restorePreviousWiFiAfterFailedSave(){
  WiFi.disconnect(false,false);
  if(wifiHaveSaved){WiFi.begin(savedSsid.c_str(),savedPass.c_str());lastWiFiRetry=millis();} else WiFi.disconnect(false,false);
}

void clearSavedConfig(){
  prefs.remove("wifi_ssid");prefs.remove("wifi_pass");prefs.remove("monitor_id");prefs.remove("device_id");
  savedSsid="";savedPass="";configuredSSID="";configuredPassword="";configuredMonitorId=0;hasSavedConfig=false;wifiHaveSaved=false;wifiConnecting=false;wifiNeedPassword=false;authFailCount=0;
  WiFi.disconnect(true,true);Serial.println("Provisioning settings erased; calibration/totals retained.");
}

bool connectWiFiWithCredentials(const String& ssid,const String& password){
  Serial.print("Connecting to Wi-Fi SSID: ");Serial.println(ssid); WiFi.mode(WIFI_STA);WiFi.disconnect(false,false);delay(150);WiFi.begin(ssid.c_str(),password.c_str());
  uint32_t startTime=millis(); while(WiFi.status()!=WL_CONNECTED&&millis()-startTime<WIFI_CONNECT_TIMEOUT_MS){delay(250);}
  if(WiFi.status()==WL_CONNECTED){Serial.print("Wi-Fi connected. IP: ");Serial.println(WiFi.localIP());return true;} Serial.println("Wi-Fi connection attempt timed out or failed.");WiFi.disconnect(false,false);return false;
}

void processProvisioningPayload(){
  if(!configPayloadReady)return; String payload=completedPayload;completedPayload="";configPayloadReady=false;provisioningInProgress=true;sendStatus("received");delay(100);sendStatus("busy");
  StaticJsonDocument<1024> doc; DeserializationError parseError=deserializeJson(doc,payload);payload="";
  if(parseError){Serial.println("Provisioning rejected: invalid/incomplete JSON.");sendStatus("error");provisioningInProgress=false;return;}

  const char* receivedCode=doc["device_code"] | ""; const char* receivedDeviceId=doc["device_id"] | ""; const char* ssidValue=doc["wifi_ssid"] | ""; const char* passwordValue=doc["wifi_password"] | "";
  if(!doc["monitor_id"].is<uint32_t>()){Serial.println("Provisioning rejected: monitor_id must be a JSON integer.");sendStatus("error");provisioningInProgress=false;return;}
  uint32_t monitorId=doc["monitor_id"].as<uint32_t>(); size_t ssidLen=strlen(ssidValue);size_t passwordLen=strlen(passwordValue);
  bool valid=String(receivedCode)==DEVICE_CODE && String(receivedDeviceId)==DEVICE_ID && ssidLen>=1&&ssidLen<=32&&passwordLen<=64&&monitorId>0;
  if(!valid){Serial.println("Provisioning rejected: validation failed.");sendStatus("error");provisioningInProgress=false;return;}

  String newSSID=String(ssidValue);String newPassword=String(passwordValue);doc.clear();
  if(!connectWiFiWithCredentials(newSSID,newPassword)){Serial.println("Configuration NOT saved. Existing saved settings preserved.");sendStatus("wifi_failed");restorePreviousWiFiAfterFailedSave();provisioningInProgress=false;return;}
  sendStatus("wifi_connected");delay(150);

  if(!saveConfigToNVS(newSSID,newPassword,monitorId)){Serial.println("NVS SAVE/VERIFICATION FAILED.");rollbackNVSAfterFailedSave();restorePreviousWiFiAfterFailedSave();sendStatus("error");provisioningInProgress=false;return;}

  savedSsid=newSSID;savedPass=newPassword;configuredSSID=newSSID;configuredPassword=newPassword;configuredMonitorId=monitorId;hasSavedConfig=true;wifiHaveSaved=true;
  wifiConnecting=false;wifiNeedPassword=false;wifiWasConnected=true;hasEverWifiConnected=true;wifiLostNotificationSent=false;authFailCount=0;
  lastHeartbeatTime=millis();lastHeartbeatAttemptTime=millis();lastHeartbeatSucceeded=false;
  Serial.println("CONFIGURATION SAVED SUCCESSFULLY");sendStatus("configured");provisioningInProgress=false;
}

void setupBLE(){
  BLEDevice::init(BLE_NAME);BLEDevice::setMTU(517);bleServer=BLEDevice::createServer();bleServer->setCallbacks(new AWServerCallbacks());
  BLEService* service=bleServer->createService(BLE_SERVICE_UUID);
  txCharacteristic=service->createCharacteristic(BLE_TX_UUID,BLECharacteristic::PROPERTY_NOTIFY);txCharacteristic->addDescriptor(new BLE2902());
  rxCharacteristic=service->createCharacteristic(BLE_RX_UUID,BLECharacteristic::PROPERTY_WRITE|BLECharacteristic::PROPERTY_WRITE_NR);rxCharacteristic->setCallbacks(new AWRXCallbacks());
  service->start();BLEAdvertising* advertising=BLEDevice::getAdvertising();advertising->addServiceUUID(BLE_SERVICE_UUID);advertising->setScanResponse(true);advertising->setMinPreferred(0x06);advertising->setMaxPreferred(0x12);BLEDevice::startAdvertising();
  Serial.print("BLE advertising as: ");Serial.println(BLE_NAME);
}

// =====================================================================
// SUPABASE POSTGREST + COMPONENTS
// =====================================================================
String jsonEscape(String input){input.replace("\\","\\\\");input.replace("\"","\\\"");input.replace("\n","\\n");input.replace("\r","\\r");return input;}

bool supabaseHttpRequest(const char* method,const String& endpoint,const String& jsonPayload,const char* prefer,unsigned long timeoutMs=5000,int* responseCode=nullptr){
  if(WiFi.status()!=WL_CONNECTED){if(responseCode)*responseCode=-1;return false;} WiFiClientSecure client;client.setInsecure();HTTPClient http;
  if(!http.begin(client,endpoint)){if(responseCode)*responseCode=-1;return false;} http.setTimeout(timeoutMs);http.addHeader("apikey",SUPABASE_PUBLISHABLE_KEY);http.addHeader("Authorization",String("Bearer ")+SUPABASE_PUBLISHABLE_KEY);http.addHeader("Content-Type","application/json");if(prefer&&prefer[0])http.addHeader("Prefer",prefer);
  int httpCode=http.sendRequest(method,jsonPayload);if(responseCode)*responseCode=httpCode; bool ok=httpCode>=200&&httpCode<300;
  if(!ok){Serial.printf("[Supabase] %s failed HTTP %d\n",method,httpCode);if(httpCode>0){String response=http.getString();if(response.length())Serial.println(response);}} else Serial.printf("[Supabase] %s success (%d)\n",method,httpCode);http.end();return ok;
}

bool supabasePatch(String jsonPayload,int* responseCode=nullptr){
  if(configuredMonitorId==0){if(responseCode)*responseCode=-1;Serial.println("[Supabase] Skipped: invalid monitor_id.");return false;}
  String endpoint=String(SUPABASE_URL)+"/rest/v1/"+SUPABASE_TABLE+"?monitor_id=eq."+String(configuredMonitorId); return supabaseHttpRequest("PATCH",endpoint,jsonPayload,"return=minimal",HEARTBEAT_HTTP_TIMEOUT_MS,responseCode);
}

bool supabaseRpcPost(const char* functionName,const String& jsonPayload,int* responseCode=nullptr){return supabaseHttpRequest("POST",String(SUPABASE_URL)+"/rest/v1/rpc/"+functionName,jsonPayload,"return=minimal",5000,responseCode);}

void setNullableNumber(JsonVariant target,float value,bool valid){if(valid&&!isnan(value)&&isfinite(value))target.set(value);else target.set(nullptr);}

float nonNegative(float value){return isfinite(value)&&value>0.0f?value:0.0f;}

const char* solarStatus(){
  float w=solar_W; if(!solarReady||!isfinite(w))return "Low"; if(w>=0.60f*SOLAR_RATED_W)return "High"; if(w>=0.20f*SOLAR_RATED_W)return "Moderate";return "Low";
}

const char* batteryDbStatus(){
  if(!battReady||!isfinite(batt_A)||!isfinite(batt_V))return "Reading Error";
  if(batt_A < -0.20f)return "Charging"; if(batt_A>0.20f)return "Discharging";return "Idle";
}

float currentLoadW(){return (battReady&&isfinite(netAppliance_W))?max(0.0f,netAppliance_W):0;}
float currentLoadValid(){return battReady&&isfinite(netAppliance_W);}

String formatTimeRemaining(){
  if(!battReady||soc_pct<=20||!isfinite(soc_pct)||!isfinite(batt_V))return "0h 00m";
  float percentage=0,remainingWh=0; batteryFromVoltage(batt_V,percentage,remainingWh); if(percentage<=20)return "0h 00m";
  float usableWh=clampf(remainingWh-BATT_RESERVE_WH,0,BATT_USABLE_WH);
  float netDrain=max(0.0f,currentLoadW()-(isfinite(solar_W)?max(0.0f,solar_W):0.0f)); if(netDrain<=0)return "0h 00m";
  float hours=usableWh/netDrain; if(!isfinite(hours))return "0h 00m"; unsigned long minutes=(unsigned long)(hours*60.0f); unsigned long h=minutes/60,m=minutes%60; return String(h)+"h "+(m<10?"0":"")+String(m)+"m";
}

bool sendHeartbeat(){
  if(WiFi.status()!=WL_CONNECTED)return false; if(!hasSavedConfig||configuredMonitorId==0){Serial.println("[Heartbeat] No valid provisioned monitor ID.");return false;}
  String timestamp=getISOTimePH();if(timestamp.length()==0){Serial.println("[Heartbeat] Waiting for valid time.");return false;} String sampledAt=lastSampleTimestamp.length()?lastSampleTimestamp:timestamp;

  bool solarNumbers=solarReady&&isfinite(solar_V)&&isfinite(solar_A)&&isfinite(solar_W); bool battNumbers=battReady&&isfinite(batt_V); bool currentNumbers=battReady&&isfinite(batt_A); bool loadNumbers=battReady&&isfinite(netAppliance_W);
  float percentage=0,wattHours=0; bool batteryValid=battNumbers&&batt_V>=0; if(batteryValid){float percentRaw;float whRaw;batteryFromVoltage(batt_V,percentRaw,whRaw);percentage=percentRaw;wattHours=whRaw;}
  bool panelValid=panelTempValid&&validTemperatureReading(d11_Temp); bool interiorValid=interiorTempValid&&validTemperatureReading(d22_Temp);
  bool dodSafe=batteryValid&&currentNumbers&&soc_pct>=20; const char* dodStatus=dodSafe?"Safe":"Unsafe";

  StaticJsonDocument<3072> doc;
  if(batteryValid){doc["INA228 Voltage Percentage"]=clampi((int)(percentage+0.5f),0,100);doc["INA228 Voltage"]=batt_V;doc["INA228 Load Side battery watt_hour"]=clampi((int)(wattHours+0.5f),0,(int)BATT_CAPACITY_WH);} else {doc["INA228 Voltage Percentage"].set(nullptr);doc["INA228 Voltage"].set(nullptr);doc["INA228 Load Side battery watt_hour"].set(nullptr);}
  doc["INA228 Load Battery status"]=batteryDbStatus(); String timeRemaining=formatTimeRemaining();doc["INA228 Load battery time remaining"]=timeRemaining.c_str(); doc["INA228 Load Side dod_status"]=dodStatus;
  if(loadNumbers)doc["INA228 Load Side battery load"]=nonNegative(netAppliance_W);else doc["INA228 Load Side battery load"].set(nullptr);
  if(isfinite(loadToday_Wh))doc["INA228 Load Side total energy"]=nonNegative(loadToday_Wh);else doc["INA228 Load Side total energy"].set(nullptr);

  if(solarNumbers){doc["INA228 Solar Side input"]=nonNegative(solar_W);doc["INA228 Solar Side voltage"]=nonNegative(solar_V);doc["INA228 Solar Side current"]=nonNegative(solar_A);} else {doc["INA228 Solar Side input"].set(nullptr);doc["INA228 Solar Side voltage"].set(nullptr);doc["INA228 Solar Side current"].set(nullptr);}
  doc["INA228 Solar Side solar status"]=solarStatus(); char timerBuf[16];unsigned long s=solarTimerSeconds;snprintf(timerBuf,sizeof(timerBuf),"%02lu:%02lu:%02lu",(s/3600)%24,(s/60)%60,s%60);doc["INA228 Solar Side timer"]=timerBuf;

  doc["ESP32 Status"]="Online";doc["ESP32 Last seen"]=timestamp.c_str();doc["ESP32 Sampled at"]=sampledAt.c_str();
  if(panelValid)doc[PANEL_TEMP_COLUMN]=d11_Temp;else doc[PANEL_TEMP_COLUMN].set(nullptr);doc[PANEL_TEMP_STATUS_COLUMN]=panelTempStatus.c_str();
  if(interiorValid)doc[INTERIOR_TEMP_COLUMN]=d22_Temp;else doc[INTERIOR_TEMP_COLUMN].set(nullptr);doc[INTERIOR_TEMP_STATUS_COLUMN]=interiorTempStatus.c_str();

  // Remaining schema columns, including monotonic accumulators.
  if(isfinite(cumulativeEnergyInputWh))doc["cumulative_energy_input_wh"]=nonNegative(cumulativeEnergyInputWh);else doc["cumulative_energy_input_wh"].set(nullptr);
  if(isfinite(cumulativeEnergyOutputWh))doc["cumulative_energy_output_wh"]=nonNegative(cumulativeEnergyOutputWh);else doc["cumulative_energy_output_wh"].set(nullptr);
  // server-owned not sent: monitor_id, user_id, heartbeat_expires_at

  String payload;serializeJson(doc,payload);Serial.println("[Heartbeat] Sending full telemetry.");return supabasePatch(payload);
}

bool reportComponentStatus(const char* componentName,bool active){
  if(componentName==nullptr||configuredMonitorId==0||WiFi.status()!=WL_CONNECTED)return false;
  StaticJsonDocument<192> doc;doc["p_monitor_id"]=configuredMonitorId;doc["p_component_name"]=componentName;doc["p_active"]=active;String payload;serializeJson(doc,payload);int httpCode=-1;bool ok=supabaseRpcPost("report_component_status",payload,&httpCode);if(!ok)Serial.printf("[Components] %s report failed HTTP %d\n",componentName,httpCode);return ok;
}

void reportAllComponentStatuses(){
  int accepted=0,total=0;
  total++;if(reportComponentStatus("ESP32",WiFi.status()==WL_CONNECTED))accepted++;
  total++;if(reportComponentStatus("SPI TFT Display",tftReady))accepted++;
  total++;if(reportComponentStatus("INA228 Solar",solarReady&&isfinite(solar_W)))accepted++; total++;if(reportComponentStatus("INA228 Load",battReady&&isfinite(batt_V)&&isfinite(batt_A)))accepted++;
  total++;if(reportComponentStatus("DHT11",panelTempValid))accepted++; total++;if(reportComponentStatus("DHT22",interiorTempValid))accepted++;
#if USE_DS3231
  total++;if(reportComponentStatus("DS3231 RTC",rtcReady))accepted++;
#endif
  // Relay + fan are still installed. p_active means "hardware present/wired",
  // not "fan currently running" (that is fansOn, shown in serial/status).
  total++;if(reportComponentStatus("Relay Module 5V 1 Channel",relayModuleConnected))accepted++;
  total++;if(reportComponentStatus("5V DC Fan",relayModuleConnected))accepted++;
  // No DS18B20, INA219, INA226, Buck Converter or unknown names.
  Serial.printf("[Components] %d/%d accepted.\n",accepted,total);
}

// =====================================================================
// I2C + INA228
// =====================================================================
int i2cScan(TwoWire &w,const char* name,char* out,size_t outN){
  int found=0;out[0]='\0';for(uint8_t a=1;a<127;a++){w.beginTransmission(a);if(w.endTransmission()==0){found++;char t[8];snprintf(t,sizeof t,"%s%02X",found>1?" ":"",a);strncat(out,t,outN-strlen(out)-1);Serial.printf("[I2C] %s device 0x%02X\n",name,a);}}if(!found)Serial.printf("[I2C] %s no device answered\n",name);return found;
}

void i2cRecover(TwoWire &w,int sda,int scl){
  Serial.println("[I2C] bus recovery");w.end();pinMode(sda,INPUT_PULLUP);pinMode(scl,OUTPUT);digitalWrite(scl,HIGH);for(int i=0;i<9;i++){digitalWrite(scl,LOW);delayMicroseconds(6);digitalWrite(scl,HIGH);delayMicroseconds(6);}pinMode(sda,OUTPUT);digitalWrite(sda,LOW);delayMicroseconds(6);digitalWrite(scl,HIGH);delayMicroseconds(6);digitalWrite(sda,HIGH);delayMicroseconds(6);w.begin(sda,scl,I2C_FREQ_HZ);w.setTimeOut(50);
}

bool inaConfigure(INA228 &ina,float shunt,float maxA,const char* name){
  if(!ina.begin()){Serial.printf("[I2C] %s INA228 begin failed\n",name);return false;}
  int err=ina.setMaxCurrentShunt(maxA,shunt); if(err!=0){Serial.printf("[I2C] %s setMaxCurrentShunt error %d\n",name,err);return false;}
  ina.setAverage(INA228_16_SAMPLES); ina.setBusVoltageConversionTime(INA228_1052_us);ina.setShuntVoltageConversionTime(INA228_1052_us);ina.setTemperatureConversionTime(INA228_1052_us);ina.setMode(INA228_MODE_CONT_TEMP_BUS_SHUNT);delay(60);return ina.isConnected();
}
bool inaAlive(INA228 &ina){return ina.isConnected();}

void inaHealthTick(){
  unsigned long now=millis();
  if(now-lastInaProbeMs>=INA_PROBE_MS){
    lastInaProbeMs=now;
    if(solarReady){if(inaAlive(inaSolar))solarMiss=0;else if(++solarMiss>=3){solarReady=false;solarMiss=0;Serial.println("[I2C] solar INA228 LOST");}}
    if(battReady){if(inaAlive(inaBatt))battMiss=0;else if(++battMiss>=3){battReady=false;battMiss=0;Serial.println("[I2C] battery INA228 LOST");}}
  }
  if(!solarReady&&now-lastSolarRetryMs>=INA_RETRY_MS){lastSolarRetryMs=now;if(++solarRetries%3==0)i2cRecover(Wire,SDA_SOLAR_PIN,SCL_SOLAR_PIN);solarReady=inaConfigure(inaSolar,SOLAR_SHUNT_OHMS,SOLAR_MAX_AMPS,"solar");if(solarReady)Serial.println("[I2C] solar INA228 ONLINE");}
  if(!battReady&&now-lastBattRetryMs>=INA_RETRY_MS){lastBattRetryMs=now;if(++battRetries%3==0)i2cRecover(Wire1,SDA_BATT_PIN,SCL_BATT_PIN);battReady=inaConfigure(inaBatt,BATT_SHUNT_OHMS,BATT_MAX_AMPS,"battery");if(battReady)Serial.println("[I2C] battery INA228 ONLINE");}
}

// =====================================================================
// SD CARD
// =====================================================================
#define SD_DIR "/ADLAWATT"
bool touchBusy();
static const uint32_t SD_SPEEDS[3]={1000000UL,400000UL,4000000UL};uint8_t sdSpeedIdx=0;uint32_t sdSizeMB=0;

static bool sdMountNow(int tries){
  tft.waitDisplay();digitalWrite(TFT_CS,HIGH);digitalWrite(TOUCH_CS,HIGH);digitalWrite(SD_CS,HIGH);static bool spiStarted=false;
  if(!spiStarted){SPI.begin(TFT_SCK,TFT_MISO,TFT_MOSI,-1);gpio_set_pull_mode((gpio_num_t)TFT_MISO,GPIO_PULLUP_ONLY);spiStarted=true;}
  for(int i=0;i<tries;i++){uint32_t hz=SD_SPEEDS[sdSpeedIdx%3];if(i>0)delay(40);bool began=SD.begin(SD_CS,SPI,hz);uint8_t ctype=began?SD.cardType():(uint8_t)CARD_NONE;if(began&&ctype!=CARD_NONE)return true;SD.end();digitalWrite(SD_CS,HIGH);Serial.printf("[SD] mount failed %lu Hz\n",(unsigned long)hz);sdSpeedIdx=(sdSpeedIdx+1)%3;}return false;
}
bool sdOpenSession(int tries){if(!sdMountNow(tries))return false;if(!SD.exists(SD_DIR))SD.mkdir(SD_DIR);return true;}
void sdCloseSession(){SD.end();digitalWrite(SD_CS,HIGH);}
void sdCheckAndMount(){if(sdReady)return;if(sdFailCount>0)delay(30);if(sdOpenSession(1)){sdSizeMB=(uint32_t)(SD.cardSize()/(1024ULL*1024ULL));uint8_t ctype=SD.cardType();sdCloseSession();sdReady=true;sdFailCount=0;sdMissCount=0;sdWriteFail=0;Serial.printf("[SD] ready type %u %lu MB\n",ctype,(unsigned long)sdSizeMB);}else{if(sdFailCount<255)sdFailCount++;}}

const char* batStatusText(){if(!battReady)return "No sensor";if(strcmp(systemState,"CHARGING")==0)return "Charging";if(strcmp(systemState,"LOAD ACTIVE")==0)return "In Use";return "Idle";}
void optNum(char* buf,size_t n,float v,const char* fmt){if(isnan(v))buf[0]='\0';else snprintf(buf,n,fmt,v);}
static void sdLogFailed(const char* why){Serial.printf("[SD] log row failed: %s errno %d\n",why,errno);if(++sdWriteFail>=3){sdReady=false;sdWriteFail=0;sdFailCount=0;}}

void sdLogRow(){
  if(!sdReady)return;struct tm t;char path[40],dateS[16],timeS[20];
  if(getLocalTimeSafe(&t)){strftime(dateS,sizeof dateS,"%Y-%m-%d",&t);strftime(timeS,sizeof timeS,"%H:%M:%S",&t);snprintf(path,sizeof path,"%s/%04d%02d%02d.CSV",SD_DIR,t.tm_year+1900,t.tm_mon+1,t.tm_mday);} else {unsigned long s=millis()/1000UL;strcpy(dateS,"N/A");snprintf(timeS,sizeof timeS,"up %02lu:%02lu:%02lu",s/3600,(s/60)%60,s%60);snprintf(path,sizeof path,"%s/NOTIME.CSV",SD_DIR);}
  char tp[12],ti[12],hi[12];optNum(tp,sizeof tp,d11_Temp,"%.1f");optNum(ti,sizeof ti,d22_Temp,"%.1f");optNum(hi,sizeof hi,d22_Hum,"%.0f");if(!sdOpenSession(2)){sdLogFailed("mount");return;}
  File f=SD.open(path,FILE_APPEND);if(!f){sdCloseSession();sdLogFailed("open");return;}if(f.size()==0)f.println("Date,Time,Solar Power (W),Solar Voltage (V),Solar Current (A),Solar Today (Wh),Battery (%),Battery Voltage (V),Battery Current (A),Battery Status,Load Power (W),Load Today (Wh),Panel Temp (C),Inside Temp (C),Inside Humidity (%)");
  float solarSafe=solarReady?solar_W:0,solarVSafe=solarReady?solar_V:0,solarASafe=solarReady?solar_A:0,battVSafe=battReady?batt_V:0,battASafe=battReady?batt_A:0;size_t wr=f.printf("%s,%s,%.1f,%.2f,%.2f,%.1f,%.0f,%.2f,%.2f,%s,%.1f,%.1f,%s,%s,%s\n",dateS,timeS,solarSafe,solarVSafe,solarASafe,solarToday_Wh,soc_pct,battVSafe,battASafe,batStatusText(),netAppliance_W,loadToday_Wh,tp,ti,hi);f.close();sdCloseSession();if(wr==0){sdLogFailed("write");return;}sdWriteFail=0;sdRows++;
}
void sdAppendDailySummary(int32_t id,float solarWh,float loadWh){if(!sdReady)return;if(!sdOpenSession(2))return;File f=SD.open(SD_DIR "/SUMMARY.CSV",FILE_APPEND);if(f){if(f.size()==0)f.println("Date,Solar Collected (Wh),Load Used (Wh)");f.printf("%04ld-%02ld-%02ld,%.1f,%.1f\n",(long)(id/10000),(long)((id/100)%100),(long)(id%100),solarWh,loadWh);f.close();}sdCloseSession();}
void checkDayRollover(){
  int32_t id=currentDayId();if(id==0)return;if(dayId==0){dayId=id;solarTimerSeconds=0;prefs.putInt("day_id",dayId);prefs.putUInt("solar_sec",0);return;}if(id!=dayId){sdAppendDailySummary(dayId,solarToday_Wh,loadToday_Wh);solarToday_Wh=0;loadToday_Wh=0;solarTimerSeconds=0;dayId=id;saveTotals();}
}

// =====================================================================
// SCREEN HELPERS + FIELDS
// =====================================================================
#define HDR_LINE_Y 45
#define CARD_Y1 48
#define CARD_H1 146
#define CARD_Y2 198
#define CARD_H2 76
#define CARD_W 152
#define BTN_Y 280
#define BTN_H 36
const int CARD_X[3]={6,164,322};
#define TY(dy) (CARD_Y1+(dy))
#define BY(dy) (CARD_Y2+(dy))
#define DY_LABEL 3
#define DY_BIG 19
#define DY_BIG_H 36
#define DY_SUB 64
#define DY_BAR 56
#define DY_STATUS 75
#define DY_DIV 92
#define DY_CAP 96
#define DY_LOWER 114

enum FieldId {F_TIME=0,F_DATE,F_SD,F_WIFI,F_SOL_W,F_SOL_A,F_SOL_V,F_BAT_PCT,F_BAT_BAR,F_BAT_ST,F_BAT_V,F_LD_W,F_LD_ST,F_LD_WH,F_PANEL_T,F_IN_T,F_IN_H,F_COUNT};String fieldCache[F_COUNT];
void invalidateFields(){for(int i=0;i<F_COUNT;i++)fieldCache[i]="\x01";}
bool fieldChanged(int id,const String& key){if(fieldCache[id]==key)return false;fieldCache[id]=key;return true;}
void putText(int x,int y,const lgfx::IFont* f,uint16_t fg,const char* s){tft.setFont(f);tft.setTextSize(1);tft.setTextColor(fg);tft.drawString(s,x,y);}
int textW(const lgfx::IFont* f,const char* s){tft.setFont(f);tft.setTextSize(1);return tft.textWidth(s);}
void putCentered(int cx,int y,const lgfx::IFont* f,uint16_t fg,const char* s){putText(cx-textW(f,s)/2,y,f,fg,s);}
String fitText(String s,const lgfx::IFont* f,int maxW){if(textW(f,s.c_str())<=maxW)return s;while(s.length()>1&&textW(f,(s+"..").c_str())>maxW)s.remove(s.length()-1);return s+"..";}
void fieldCentered(int id,int cx,int y,int w,int h,uint16_t bg,const lgfx::IFont* f,uint16_t fg,const String& s){String key=s+"|"+String((int)fg);if(!fieldChanged(id,key))return;tft.fillRect(cx-w/2,y,w,h,bg);putCentered(cx,y,f,fg,s.c_str());}
void fieldValueUnit(int id,int cx,int y,int w,int h,uint16_t bg,const String& num,const char* unit,uint16_t fg,bool degree){String key=num+unit+(degree?"d":"n")+"|"+String((int)fg);if(!fieldChanged(id,key))return;tft.fillRect(cx-w/2,y,w,h,bg);int wn=textW(&fonts::FreeSansBold18pt7b,num.c_str());int wu=degree?(textW(&fonts::FreeSansBold12pt7b,"C")+10):textW(&fonts::FreeSansBold12pt7b,unit);int x0=cx-(wn+6+wu)/2;putText(x0,y,&fonts::FreeSansBold18pt7b,fg,num.c_str());if(degree){tft.drawCircle(x0+wn+9,y+7,3,fg);putText(x0+wn+14,y+11,&fonts::FreeSansBold12pt7b,fg,"C");}else putText(x0+wn+6,y+11,&fonts::FreeSansBold12pt7b,fg,unit);}
String fmtPower(float w){char b[16];if(!isfinite(w))strcpy(b,"0");else if(w<0.05f)strcpy(b,"0");else if(w<100.0f)snprintf(b,sizeof b,"%.1f",w);else snprintf(b,sizeof b,"%.0f",w);return String(b);}
String fmtEnergy(float wh){char b[24];if(!isfinite(wh))strcpy(b,"-- Wh");else if(wh>=1000.0f)snprintf(b,sizeof b,"%.2f kWh",wh/1000.0f);else snprintf(b,sizeof b,"%.1f Wh",wh);return String(b);}
String fmtTemp(float t){if(!isfinite(t))return String("--");char b[12];snprintf(b,sizeof b,"%.1f",t);return String(b);}
String fmtHum(float h){if(!isfinite(h))return String("--");char b[12];snprintf(b,sizeof b,"%.0f",h);return String(b);}
uint16_t socColor(float p){if(p>=50)return COL_TEAL;if(p>=20)return COL_GOLD;return COL_BAD;}

void updateClock(){
  if(currentScreen!=SCREEN_DASHBOARD)return;struct tm t;char tStr[12]="--:--:--";char ap[3]="";char dStr[32]="Connect Wi-Fi to set time";
  if(getLocalTimeSafe(&t)){int h12=t.tm_hour%12;if(h12==0)h12=12;snprintf(tStr,sizeof tStr,"%d:%02d:%02d",h12,t.tm_min,t.tm_sec);strcpy(ap,t.tm_hour>=12?"PM":"AM");strftime(dStr,sizeof dStr,"%a, %d %b %Y",&t);}
  String key=String(tStr)+ap;if(fieldChanged(F_TIME,key)){tft.fillRect(118,2,216,25,COL_HDR);int w1=textW(&fonts::FreeSansBold12pt7b,tStr);int w2=ap[0]?textW(&fonts::FreeSansBold9pt7b,ap):0;int total=w1+(ap[0]?5+w2:0);int x0=226-total/2;putText(x0,3,&fonts::FreeSansBold12pt7b,WHITE,tStr);if(ap[0])putText(x0+w1+5,8,&fonts::FreeSansBold9pt7b,HDR_ACCENT,ap);}fieldCentered(F_DATE,226,27,216,16,COL_HDR,&fonts::Font2,HDR_SUB,String(dStr));
}
void updateSdBadge(){if(currentScreen!=SCREEN_DASHBOARD||!fieldChanged(F_SD,sdReady?"1":"0"))return;tft.fillRect(6,26,110,17,COL_HDR);putText(8,27,&fonts::Font2,sdReady?HDR_OK:HDR_BAD,sdReady?"SD: Logging":"NO SD CARD");}
void drawBtn(int x,int w,const char* label,uint16_t border){tft.fillRoundRect(x,BTN_Y,w,BTN_H,8,COL_BTN);tft.drawRoundRect(x,BTN_Y,w,BTN_H,8,border);putCentered(x+w/2,BTN_Y+8,&fonts::FreeSansBold9pt7b,WHITE,label);}
void drawButtons(bool conn){drawBtn(6,228,"WI-FI SETUP",conn?HDR_OK:HDR_ACCENT);drawBtn(246,228,"QR CODE",HDR_SUB);}
void updateWifiHeader(){
  if(currentScreen!=SCREEN_DASHBOARD)return;bool conn=WiFi.status()==WL_CONNECTED;int st=conn?1:(wifiNeedPassword?2:(wifiConnecting?3:(wifiHaveSaved?4:0)));String ssid=conn?WiFi.SSID():savedSsid;String key=String(st)+ssid;if(!fieldChanged(F_WIFI,key))return;tft.fillRect(338,2,140,41,COL_HDR);uint16_t c=conn?HDR_OK:HDR_BAD;const char* label=conn?"Online":(st==2?"Password?":(st==3?"Connecting":"Offline"));tft.fillCircle(348,13,5,c);putText(358,3,&fonts::FreeSansBold9pt7b,c,label);String line;if(conn)line=ssid;else if(st==2)line="Tap: new password";else if(st==3||st==4)line=ssid;else line="Tap to set Wi-Fi";line=fitText(line,&fonts::Font2,136);putText(340,27,&fonts::Font2,HDR_SUB,line.c_str());drawButtons(conn);
}
void updateBatteryBar(float pct,uint16_t col){String key=String((int)pct)+"|"+String((int)col);if(!fieldChanged(F_BAT_BAR,key))return;const int x=CARD_X[1]+CARD_W/2-53,y=TY(DY_BAR);tft.fillRect(x+3,y+3,94,12,COL_CARD);int fw=(int)(94.0f*constrain(pct,0,100)/100.0f);if(fw>0)tft.fillRect(x+3,y+3,fw,12,col);}

void updateDashboardValues(){
  if(currentScreen!=SCREEN_DASHBOARD)return;const int cx0=CARD_X[0]+CARD_W/2,cx1=CARD_X[1]+CARD_W/2,cx2=CARD_X[2]+CARD_W/2,fw=CARD_W-12;char b[40];
  if(solarReady&&isfinite(solar_W)){fieldValueUnit(F_SOL_W,cx0,TY(DY_BIG),fw,DY_BIG_H,COL_CARD,fmtPower(solar_W),"W",COL_TEXT,false);snprintf(b,sizeof b,"Current: %.2f A",solar_A);fieldCentered(F_SOL_A,cx0,TY(DY_SUB),fw,18,COL_CARD,&fonts::Font2,COL_LABEL,String(b));snprintf(b,sizeof b,"%.2f V",solar_V);fieldCentered(F_SOL_V,cx0,TY(DY_LOWER),fw,28,COL_CARD,&fonts::FreeSansBold12pt7b,COL_GOLD,String(b));} else {fieldValueUnit(F_SOL_W,cx0,TY(DY_BIG),fw,DY_BIG_H,COL_CARD,String("--"),"W",COL_BAD,false);fieldCentered(F_SOL_A,cx0,TY(DY_SUB),fw,18,COL_CARD,&fonts::Font2,COL_BAD,String("Sensor offline"));fieldCentered(F_SOL_V,cx0,TY(DY_LOWER),fw,28,COL_CARD,&fonts::FreeSansBold12pt7b,COL_BAD,String("-- V"));}
  if(battReady){uint16_t sc=socColor(soc_pct);char pc[8];snprintf(pc,sizeof pc,"%.0f",soc_pct);fieldValueUnit(F_BAT_PCT,cx1,TY(DY_BIG),fw,DY_BIG_H,COL_CARD,String(pc),"%",sc,false);updateBatteryBar(soc_pct,sc);const char* st=batStatusText();uint16_t stc=strcmp(st,"Charging")==0?COL_OKGRN:(strcmp(st,"In Use")==0?COL_WARN:COL_TEAL);fieldCentered(F_BAT_ST,cx1,TY(DY_STATUS),fw,16,COL_CARD,&fonts::Font2,stc,String(st));snprintf(b,sizeof b,"%.2f V",batt_V);fieldCentered(F_BAT_V,cx1,TY(DY_LOWER),fw,28,COL_CARD,&fonts::FreeSansBold12pt7b,COL_SKY,String(b));} else {fieldValueUnit(F_BAT_PCT,cx1,TY(DY_BIG),fw,DY_BIG_H,COL_CARD,String("--"),"%",COL_BAD,false);updateBatteryBar(0,COL_BORDER);fieldCentered(F_BAT_ST,cx1,TY(DY_STATUS),fw,16,COL_CARD,&fonts::Font2,COL_BAD,String("No sensor"));fieldCentered(F_BAT_V,cx1,TY(DY_LOWER),fw,28,COL_CARD,&fonts::FreeSansBold12pt7b,COL_BAD,String("-- V"));}
  if(battReady){fieldValueUnit(F_LD_W,cx2,TY(DY_BIG),fw,DY_BIG_H,COL_CARD,fmtPower(netAppliance_W),"W",COL_TEAL,false);fieldCentered(F_LD_ST,cx2,TY(DY_SUB),fw,18,COL_CARD,&fonts::Font2,COL_LABEL,String(netAppliance_W>0?"Load running":"No load"));} else {fieldValueUnit(F_LD_W,cx2,TY(DY_BIG),fw,DY_BIG_H,COL_CARD,String("--"),"W",COL_BAD,false);fieldCentered(F_LD_ST,cx2,TY(DY_SUB),fw,18,COL_CARD,&fonts::Font2,COL_BAD,String("Sensor offline"));}fieldCentered(F_LD_WH,cx2,TY(DY_LOWER),fw,28,COL_CARD,&fonts::FreeSansBold12pt7b,COL_TEAL,fmtEnergy(loadToday_Wh));
  fieldValueUnit(F_PANEL_T,cx0,BY(26),fw,44,COL_CARD,fmtTemp(d11_Temp),"",COL_TEAL,true);fieldValueUnit(F_IN_T,cx1,BY(26),fw,44,COL_CARD,fmtTemp(d22_Temp),"",COL_GOLD,true);fieldValueUnit(F_IN_H,cx2,BY(26),fw,44,COL_CARD,fmtHum(d22_Hum),"%",COL_SKY,false);
}
void refreshDashboard(){updateClock();updateWifiHeader();updateSdBadge();updateDashboardValues();}
void drawHeaderBar(int h){tft.fillRect(0,0,480,h-3,COL_HDR);tft.fillRect(0,h-3,480,3,HDR_ACCENT);}
void drawCard(int x,int y,int w,int h){tft.fillRoundRect(x,y,w,h,8,COL_CARD);tft.drawRoundRect(x,y,w,h,8,COL_BORDER);}

void drawDashboardScreen(){
  currentScreen=SCREEN_DASHBOARD;btnClear();tft.fillScreen(COL_BG);drawHeaderBar(46);putText(8,4,&fonts::FreeSansBold9pt7b,WHITE,"ADLA");putText(8+textW(&fonts::FreeSansBold9pt7b,"ADLA"),4,&fonts::FreeSansBold9pt7b,HDR_ACCENT,"WATT");
  const char* topLabels[3]={"SOLAR","BATTERY","LOAD"};for(int i=0;i<3;i++){drawCard(CARD_X[i],CARD_Y1,CARD_W,CARD_H1);putCentered(CARD_X[i]+CARD_W/2,TY(DY_LABEL),&fonts::Font2,COL_TEAL,topLabels[i]);}const char* capLabels[3]={"Voltage","Voltage","Used today"};for(int i=0;i<3;i++){tft.drawFastHLine(CARD_X[i]+12,TY(DY_DIV),CARD_W-24,COL_BORDER);putCentered(CARD_X[i]+CARD_W/2,TY(DY_CAP),&fonts::Font2,COL_LABEL,capLabels[i]);}const int bx=CARD_X[1]+CARD_W/2-53;tft.drawRoundRect(bx,TY(DY_BAR),100,18,4,COL_TEXT);tft.fillRect(bx+100,TY(DY_BAR)+5,5,8,COL_TEXT);const char* botLabels[3]={"PANEL TEMP","INSIDE TEMP","INSIDE HUMIDITY"};for(int i=0;i<3;i++){drawCard(CARD_X[i],CARD_Y2,CARD_W,CARD_H2);putCentered(CARD_X[i]+CARD_W/2,BY(5),&fonts::Font2,COL_TEAL,botLabels[i]);}
  btnAdd(338,2,140,41,BTN_DASH_WIFI);btnAdd(6,BTN_Y,228,BTN_H,BTN_DASH_WIFI);btnAdd(246,BTN_Y,228,BTN_H,BTN_DASH_QR);invalidateFields();refreshDashboard();
}
bool wantNight(bool& known){struct tm t;if(!getLocalTimeSafe(&t)){known=false;return nightMode;}known=true;return t.tm_hour>=NIGHT_START_HOUR||t.tm_hour<DAY_START_HOUR;}
void updateThemeIfNeeded(){static unsigned long lastCheck=0;unsigned long now=millis();if(now-lastCheck<1000)return;lastCheck=now;if(currentScreen!=SCREEN_DASHBOARD||touchBusy())return;bool known;bool night=wantNight(known);if(known&&night!=nightMode){applyTheme(night);drawDashboardScreen();updateDashboardValues();}}

// =====================================================================
// QR SCREEN
// =====================================================================
void drawQRScreen(){currentScreen=SCREEN_QR;btnClear();tft.fillScreen(WHITE);putCentered(SCREEN_W/2,8,&fonts::FreeSansBold18pt7b,BLACK,"SCAN QR CODE");int qrX=(SCREEN_W-AdlaWattQR_WIDTH)/2,qrY=50;tft.pushImage(qrX,qrY,AdlaWattQR_WIDTH,AdlaWattQR_HEIGHT,AdlaWattQR);putCentered(SCREEN_W/2,294,&fonts::FreeSans9pt7b,GRAY,"Tap anywhere to return");btnAddFull(0,0,480,320,BTN_QR_ANY);}

// =====================================================================
// WI-FI LIST + SAVED NETWORK MANAGER
// =====================================================================
void drawKeyboardScreen();   // forward declaration for password re-entry
void prepareWifiForScan(){wifiConnecting=false;if(WiFi.status()!=WL_CONNECTED){WiFi.setAutoReconnect(false);WiFi.disconnect(false,false);delay(100);}WiFi.mode(WIFI_STA);WiFi.setTxPower(WIFI_POWER_11dBm);WiFi.scanDelete();}
int scanWifiSafe(){prepareWifiForScan();int n=WiFi.scanNetworks();for(int attempt=1;attempt<3&&n<=0;attempt++){WiFi.scanDelete();WiFi.mode(WIFI_OFF);delay(200);WiFi.mode(WIFI_STA);WiFi.setTxPower(WIFI_POWER_11dBm);delay(100);n=WiFi.scanNetworks();}if(n<0)n=0;return n;}
void collectScanResults(int n){
  wifiCount=0;if(n<=0){WiFi.scanDelete();return;}const int CAND=24;String cSsid[CAND];int cRssi[CAND];bool cOpen[CAND];int cCnt=0;
  for(int i=0;i<n;i++){String s=WiFi.SSID(i);if(s.length()==0)continue;int rssi=WiFi.RSSI(i);bool open=WiFi.encryptionType(i)==WIFI_AUTH_OPEN;int found=-1;for(int j=0;j<cCnt;j++)if(cSsid[j]==s){found=j;break;}if(found>=0){if(rssi>cRssi[found])cRssi[found]=rssi;continue;}if(cCnt<CAND){cSsid[cCnt]=s;cRssi[cCnt]=rssi;cOpen[cCnt]=open;cCnt++;}}
  for(int i=1;i<cCnt;i++){int r=cRssi[i];String s=cSsid[i];bool o=cOpen[i];int j=i-1;while(j>=0&&cRssi[j]<r){cRssi[j+1]=cRssi[j];cSsid[j+1]=cSsid[j];cOpen[j+1]=cOpen[j];j--;}cRssi[j+1]=r;cSsid[j+1]=s;cOpen[j+1]=o;}wifiCount=min(cCnt,MAX_WIFI_LIST);for(int i=0;i<wifiCount;i++){wifiSSIDs[i]=cSsid[i];wifiRSSIs[i]=cRssi[i];wifiOpen[i]=cOpen[i];}WiFi.scanDelete();
}

void drawWiFiListScreen(){
  currentScreen=SCREEN_WIFI_LIST;btnClear();tft.fillScreen(COL_BG);drawHeaderBar(41);putText(14,5,&fonts::FreeSansBold12pt7b,WHITE,"Select Wi-Fi");tft.fillRoundRect(258,6,80,30,6,COL_BAD);putCentered(298,10,&fonts::FreeSansBold9pt7b,WHITE,"BACK");tft.fillRoundRect(346,6,126,30,6,HDR_ACCENT);putCentered(409,10,&fonts::FreeSansBold9pt7b,HDR_BTN_TXT,"REFRESH");putCentered(240,140,&fonts::FreeSansBold12pt7b,COL_GOLD,"Scanning Wi-Fi networks...");int n=scanWifiSafe();collectScanResults(n);sdHoldUntil=millis()+3000;tft.fillRect(0,44,480,276,COL_BG);btnAdd(258,6,80,30,BTN_LIST_BACK);btnAdd(346,6,126,30,BTN_LIST_REFRESH);bool conn=WiFi.status()==WL_CONNECTED;String connSsid=conn?WiFi.SSID():String("");
  if(wifiCount<=0){putCentered(240,110,&fonts::FreeSansBold12pt7b,COL_BAD,"No Wi-Fi found");putCentered(240,145,&fonts::FreeSans9pt7b,COL_TEXT,"Tap REFRESH to scan again");}
  for(int i=0;i<wifiCount;i++){int y=50+i*44;bool isCurrent=conn&&wifiSSIDs[i]==connSsid;tft.fillRoundRect(14,y,452,38,6,COL_CARD);tft.drawRoundRect(14,y,452,38,6,isCurrent?COL_OKGRN:COL_BORDER);if(isCurrent)tft.drawRoundRect(15,y+1,450,36,5,COL_OKGRN);String name=fitText(wifiSSIDs[i],&fonts::FreeSansBold9pt7b,320);putText(24,y+8,&fonts::FreeSansBold9pt7b,COL_TEXT,name.c_str());char sig[24];if(isCurrent)snprintf(sig,sizeof sig,"Connected");else if(wifiOpen[i])snprintf(sig,sizeof sig,"Open %d dBm",wifiRSSIs[i]);else snprintf(sig,sizeof sig,"%d dBm",wifiRSSIs[i]);uint16_t sc=isCurrent?COL_OKGRN:(wifiRSSIs[i]>=-60?COL_OKGRN:(wifiRSSIs[i]>=-75?COL_GOLD:COL_WARN));putText(456-textW(&fonts::Font2,sig),y+11,&fonts::Font2,sc,sig);btnAdd(14,y,452,38,BTN_NET_BASE+i);}tft.drawFastHLine(14,268,452,COL_BORDER);if(conn){tft.fillRoundRect(14,272,452,36,8,COL_BAD);putCentered(240,279,&fonts::FreeSansBold9pt7b,WHITE,"DISCONNECT");btnAdd(14,272,452,36,BTN_LIST_DISCONNECT);}else putCentered(240,279,&fonts::FreeSansBold9pt7b,COL_LABEL,"Not connected");
}

void disconnectWiFi(){wifiHaveSaved=false;hasSavedConfig=false;savedSsid="";savedPass="";configuredSSID="";configuredPassword="";wifiNeedPassword=false;wifiConnecting=false;authFailCount=0;WiFi.setAutoReconnect(false);WiFi.disconnect(true,true);prefs.remove("wifi_ssid");prefs.remove("wifi_pass");delay(300);drawWiFiListScreen();}

bool isAuthFailReason(uint8_t r){return r==202||r==15||r==204||r==14||r==23;}
void onWiFiEvent(WiFiEvent_t event,WiFiEventInfo_t info){if(event==ARDUINO_EVENT_WIFI_STA_DISCONNECTED){uint8_t r=info.wifi_sta_disconnected.reason;evLastReason=r;if(isAuthFailReason(r))evAuthFail=true;}}
void openPasswordPrompt(const char* banner){selectedSSID=savedSsid;selectedOpen=false;typedPassword="";kbMode=0;shiftState=0;kbBanner=banner;drawKeyboardScreen();}

void wifiManagerTick(){
  if(wifiBusy||provisioningInProgress)return;unsigned long now=millis();
  if(WiFi.status()==WL_CONNECTED){wifiConnecting=false;wifiNeedPassword=false;authFailCount=0;return;}if(!wifiHaveSaved)return;if(currentScreen==SCREEN_WIFI_LIST||currentScreen==SCREEN_WIFI_KEYBOARD)return;
  if(wifiConnecting){wl_status_t s=WiFi.status();bool authFailed=evAuthFail||(s==WL_CONNECT_FAILED&&now-wifiConnectStart>1500UL);if(authFailed){evAuthFail=false;authFailCount++;wifiConnecting=false;WiFi.disconnect(false);wifiNextAttempt=now+4000UL;Serial.printf("[WIFI] password rejected %u\n",authFailCount);}else if(s==WL_NO_SSID_AVAIL||now-wifiConnectStart>15000UL){wifiConnecting=false;WiFi.disconnect(false);wifiNextAttempt=now+10000UL;}return;}
  if(authFailCount>=2){if(!wifiNeedPassword){wifiNeedPassword=true;if((currentScreen==SCREEN_DASHBOARD||currentScreen==SCREEN_QR)&&!touchBusy())openPasswordPrompt("Wi-Fi password rejected. Re-enter it.");}return;}
  if(now>=wifiNextAttempt&&!touchBusy()){evAuthFail=false;WiFi.mode(WIFI_STA);WiFi.setTxPower(WIFI_POWER_11dBm);WiFi.begin(savedSsid.c_str(),savedPass.c_str());wifiConnecting=true;wifiConnectStart=now;sdHoldUntil=now+5000UL;Serial.println("[WIFI] reconnecting...");}
}

void readSensorsAndUpdate();
void connectToSelectedWiFi(){
  if(provisioningInProgress)return;wifiBusy=true;wifiConnecting=false;sdHoldUntil=millis()+25000UL;tft.fillRect(40,110,400,100,COL_HDR);tft.drawRect(40,110,400,100,WHITE);putCentered(240,124,&fonts::FreeSansBold12pt7b,HDR_ACCENT,"Connecting to Wi-Fi...");putCentered(240,160,&fonts::FreeSans9pt7b,WHITE,fitText(selectedSSID,&fonts::FreeSans9pt7b,360).c_str());WiFi.disconnect(true);delay(200);WiFi.mode(WIFI_STA);WiFi.setTxPower(WIFI_POWER_11dBm);WiFi.setAutoReconnect(false);evAuthFail=false;evLastReason=0;WiFi.begin(selectedSSID.c_str(),typedPassword.c_str());int result=0;unsigned long t0=millis(),lastDot=0;int dot=0;
  while(millis()-t0<20000UL){wl_status_t s=WiFi.status();if(s==WL_CONNECTED){result=1;break;}if(evAuthFail||(s==WL_CONNECT_FAILED&&millis()-t0>1500UL)){result=2;break;}if(s==WL_NO_SSID_AVAIL&&millis()-t0>4000UL){result=3;break;}if(millis()-lastDot>350){lastDot=millis();dot=(dot+1)%4;for(int i=0;i<4;i++)tft.fillCircle(210+i*20,192,4,i==dot?HDR_ACCENT:RGB565C(70,150,115));}readSensorsAndUpdate();delay(40);}if(result==0)result=4;
  if(result==1){savedSsid=selectedSSID;savedPass=typedPassword;configuredSSID=savedSsid;configuredPassword=savedPass;wifiHaveSaved=true;hasSavedConfig=configuredMonitorId>0&&wifiHaveSaved;prefs.putString("wifi_ssid",savedSsid);prefs.putString("wifi_pass",savedPass);prefs.putString("device_id",DEVICE_ID);authFailCount=0;wifiNeedPassword=false;wifiConnecting=false;kbBanner="";tft.fillRect(40,110,400,100,0x0320);tft.drawRect(40,110,400,100,GREEN);putCentered(240,124,&fonts::FreeSansBold12pt7b,GREEN,"Wi-Fi Connected!");putCentered(240,164,&fonts::FreeSans9pt7b,WHITE,("IP: "+WiFi.localIP().toString()).c_str());delay(1500);wifiBusy=false;sdHoldUntil=millis()+3000UL;drawDashboardScreen();updateDashboardValues();return;}
  WiFi.disconnect(false); if(wifiHaveSaved&&savedSsid.length()>0){WiFi.begin(savedSsid.c_str(),savedPass.c_str());} const char* shortMsg;if(result==2){shortMsg="Wrong password";kbBanner="Wrong password - enter it again";}else if(result==3){shortMsg="Network not found";kbBanner="Network not found - check the router";}else{shortMsg="Timed out";kbBanner="Timed out - try again";}tft.fillRect(40,110,400,100,0x6000);tft.drawRect(40,110,400,100,RED);putCentered(240,124,&fonts::FreeSansBold12pt7b,RGB565C(255,140,140),"Connection Failed");putCentered(240,164,&fonts::FreeSans9pt7b,WHITE,shortMsg);delay(1500);wifiBusy=false;sdHoldUntil=millis()+3000UL;if(selectedOpen)drawWiFiListScreen();else drawKeyboardScreen();
}

// =====================================================================
// PHONE-STYLE TOUCH KEYBOARD
// =====================================================================
const char* kbGetRow(int r){if(r==0)return kbNumRow;if(kbMode==0)return kbLetters[r-1];return kbSym[kbMode-1][r-1];}
char kbGetChar(int r,int c){char ch=kbGetRow(r)[c];if(kbMode==0&&shiftState>0&&ch>='a'&&ch<='z')ch-=32;return ch;}
int kbRowStartX(int r){if(r<=1)return 6;if(r==2)return 30;return 77;}int kbRowY(int r){return KB_Y0+r*KB_PITCH_Y;}
bool kbButtonGeom(int id,int* x,int* y,int* w,int* h){
  if(id>=BTN_KB_CHAR_BASE&&id<BTN_KB_CHAR_BASE+40){int r=(id-BTN_KB_CHAR_BASE)/10,c=(id-BTN_KB_CHAR_BASE)%10;if(r>3||c>=(int)strlen(kbGetRow(r)))return false;*x=kbRowStartX(r)+c*KB_PITCH_X;*y=kbRowY(r);*w=KB_KEY_W;*h=KB_KEY_H;return true;}int y3=kbRowY(3),y4=kbRowY(4);switch(id){case BTN_KB_SHIFT:*x=12;*y=y3;*w=62;*h=KB_KEY_H;return true;case BTN_KB_DEL:*x=406;*y=y3;*w=62;*h=KB_KEY_H;return true;case BTN_KB_MODE:*x=6;*y=y4;*w=66;*h=KB_KEY_H;return true;case BTN_KB_COMMA:*x=75;*y=y4;*w=44;*h=KB_KEY_H;return true;case BTN_KB_SPACE:*x=122;*y=y4;*w=178;*h=KB_KEY_H;return true;case BTN_KB_PERIOD:*x=303;*y=y4;*w=44;*h=KB_KEY_H;return true;case BTN_KB_CONNECT:*x=350;*y=y4;*w=124;*h=KB_KEY_H;return true;case BTN_KB_CANCEL:*x=386;*y=5;*w=86;*h=30;return true;case BTN_KB_SHOWHIDE:*x=378;*y=44;*w=96;*h=32;return true;}return false;
}
void drawKey(int x,int y,int w,int h,const char* label,uint16_t bg,uint16_t border,uint16_t fg,int size){tft.fillRoundRect(x,y,w,h,5,bg);tft.drawRoundRect(x,y,w,h,5,border);if(label[0]=='\0')return;const lgfx::IFont* f=(strlen(label)==1)?(const lgfx::IFont*)&fonts::FreeSansBold12pt7b:(const lgfx::IFont*)&fonts::FreeSansBold9pt7b;tft.setFont(f);tft.setTextSize(1);int th=tft.fontHeight();putCentered(x+w/2,y+(h-th)/2,f,fg,label);}
void drawShiftKey(bool pressed){
  int x,y,w,h;if(!kbButtonGeom(BTN_KB_SHIFT,&x,&y,&w,&h))return;if(kbMode!=0){drawKey(x,y,w,h,kbMode==1?"#+=":"?123",pressed?COL_TEAL:COL_KEY_ALT,COL_TEAL,pressed?COL_ON_ACCENT:COL_TEAL,2);return;}uint16_t fg=shiftState==0?COL_TEAL:(shiftState==1?COL_TEXT:COL_GOLD);if(pressed)fg=COL_ON_ACCENT;drawKey(x,y,w,h,"",pressed?COL_TEAL:COL_KEY_ALT,COL_TEAL,fg,2);int cx=x+w/2,cy=y+18;if(shiftState==0){tft.drawTriangle(cx,cy-10,cx-10,cy+2,cx+10,cy+2,fg);tft.drawRect(cx-4,cy+2,8,8,fg);}else{tft.fillTriangle(cx,cy-10,cx-10,cy+2,cx+10,cy+2,fg);tft.fillRect(cx-4,cy+2,8,8,fg);}if(shiftState==2)tft.fillRect(cx-10,y+h-8,20,3,pressed?COL_ON_ACCENT:COL_GOLD);
}
void drawKbButton(int id,bool pressed){
  int x,y,w,h;if(!kbButtonGeom(id,&x,&y,&w,&h))return;if(id==BTN_KB_SHIFT){drawShiftKey(pressed);return;}char lab[2]={0,0};const char* label="";uint16_t bg=COL_KEY,border=COL_KEY_BORDER,fg=COL_TEXT;if(id>=BTN_KB_CHAR_BASE&&id<BTN_KB_CHAR_BASE+40){int r=(id-BTN_KB_CHAR_BASE)/10,c=(id-BTN_KB_CHAR_BASE)%10;lab[0]=kbGetChar(r,c);label=lab;}else switch(id){case BTN_KB_DEL:label="DEL";bg=COL_WARN;border=COL_WARN;fg=COL_ON_ACCENT;break;case BTN_KB_MODE:label=kbMode==0?"?123":"ABC";bg=COL_KEY_ALT;border=COL_TEAL;fg=COL_TEAL;break;case BTN_KB_COMMA:label=",";break;case BTN_KB_SPACE:label="SPACE";break;case BTN_KB_PERIOD:label=".";break;case BTN_KB_CONNECT:label="CONNECT";bg=COL_OKGRN;border=COL_OKGRN;fg=COL_ON_ACCENT;break;case BTN_KB_CANCEL:label="CANCEL";bg=COL_BAD;border=COL_BAD;fg=WHITE;break;case BTN_KB_SHOWHIDE:label=pwVisible?"HIDE":"SHOW";bg=COL_KEY_ALT;border=COL_TEAL;fg=COL_TEAL;break;}if(pressed){bg=COL_TEAL;border=COL_TEAL;fg=COL_ON_ACCENT;}drawKey(x,y,w,h,label,bg,border,fg,2);
}
void registerKeyboardButtons(){btnClear();btnAdd(386,5,86,30,BTN_KB_CANCEL);btnAdd(378,44,96,32,BTN_KB_SHOWHIDE);for(int r=0;r<4;r++){int len=strlen(kbGetRow(r));for(int c=0;c<len;c++){int id=BTN_KB_CHAR_BASE+r*10+c,x,y,w,h;if(kbButtonGeom(id,&x,&y,&w,&h))btnAdd(x,y,w,h,id);}}const int ids[7]={BTN_KB_SHIFT,BTN_KB_DEL,BTN_KB_MODE,BTN_KB_COMMA,BTN_KB_SPACE,BTN_KB_PERIOD,BTN_KB_CONNECT};for(int i=0;i<7;i++){int x,y,w,h;if(kbButtonGeom(ids[i],&x,&y,&w,&h))btnAdd(x,y,w,h,ids[i]);}}
void updatePasswordBox(){const lgfx::IFont* f=&fonts::FreeSansBold9pt7b;tft.fillRoundRect(6,44,366,32,6,COL_INPUT_BG);tft.drawRoundRect(6,44,366,32,6,COL_TEAL);if(typedPassword.length()==0)putText(14,49,&fonts::FreeSans9pt7b,COL_LABEL,"Type the password");else{String shown="";if(pwVisible)shown=typedPassword;else for(size_t i=0;i<typedPassword.length();i++)shown+='*';while(shown.length()>0&&textW(f,(shown+"_").c_str())>342)shown.remove(0,1);putText(14,49,f,COL_TEXT,(shown+"_").c_str());}drawKbButton(BTN_KB_SHOWHIDE,false);}
void drawKeyboardKeys(){tft.fillRect(0,80,480,240,COL_BG);for(int r=0;r<4;r++){int len=strlen(kbGetRow(r));for(int c=0;c<len;c++)drawKbButton(BTN_KB_CHAR_BASE+r*10+c,false);}drawKbButton(BTN_KB_SHIFT,false);drawKbButton(BTN_KB_DEL,false);drawKbButton(BTN_KB_MODE,false);drawKbButton(BTN_KB_COMMA,false);drawKbButton(BTN_KB_SPACE,false);drawKbButton(BTN_KB_PERIOD,false);drawKbButton(BTN_KB_CONNECT,false);registerKeyboardButtons();}
void drawKeyboardScreen(){currentScreen=SCREEN_WIFI_KEYBOARD;tft.fillScreen(COL_BG);drawHeaderBar(41);String title=fitText("Wi-Fi: "+selectedSSID,&fonts::FreeSansBold9pt7b,366);putText(12,3,&fonts::FreeSansBold9pt7b,HDR_ACCENT,title.c_str());if(kbBanner.length()>0){String ban=fitText(kbBanner,&fonts::Font2,366);putText(12,21,&fonts::Font2,HDR_BAD,ban.c_str());}drawKbButton(BTN_KB_CANCEL,false);updatePasswordBox();drawKeyboardKeys();}
void kbTypeChar(char ch){if(typedPassword.length()>=63)return;typedPassword+=ch;updatePasswordBox();}void kbDeleteChar(){if(typedPassword.length()>0){typedPassword.remove(typedPassword.length()-1);updatePasswordBox();}}

// =====================================================================
// SMART TOUCH
// =====================================================================
enum TouchState {TS_IDLE,TS_DECIDING,TS_LOCKED,TS_IGNORE};
#define TS_SAMPLES 12
TouchState tState=TS_IDLE;unsigned long tStart=0,tLastSeen=0,tRepeatLast=0;uint32_t tEpoch=0;int16_t tsx[TS_SAMPLES],tsy[TS_SAMPLES];int tsN=0;int16_t lastRawX=0,lastRawY=0;int lockedId=-1;bool lockedRepeated=false;
bool touchBusy(){return tState!=TS_IDLE;}
void pushSample(int x,int y){if(tsN>=TS_SAMPLES){for(int i=1;i<TS_SAMPLES;i++){tsx[i-1]=tsx[i];tsy[i-1]=tsy[i];}tsN=TS_SAMPLES-1;}tsx[tsN]=x;tsy[tsN]=y;tsN++;}
bool samplesStable(int n){if(tsN<n)return false;int minX=9999,maxX=-9999,minY=9999,maxY=-9999;for(int i=tsN-n;i<tsN;i++){if(tsx[i]<minX)minX=tsx[i];if(tsx[i]>maxX)maxX=tsx[i];if(tsy[i]<minY)minY=tsy[i];if(tsy[i]>maxY)maxY=tsy[i];}return maxX-minX<=TOUCH_STABLE_PX&&maxY-minY<=TOUCH_STABLE_PX;}
int medianOf(int16_t* a,int n){int16_t t[5];for(int i=0;i<n;i++)t[i]=a[i];for(int i=1;i<n;i++){int16_t v=t[i];int j=i-1;while(j>=0&&t[j]>v){t[j+1]=t[j];j--;}t[j+1]=v;}return t[n/2];}
int findButton(int px,int py){int best=-1;long bestD=0x7FFFFFFFL;for(int i=0;i<btnCount;i++){TouchBtn& b=btns[i];int cx=b.x+b.w/2,cy=b.y+b.h/2,dx=px-cx,dy=py-cy;if(b.full){if(px<b.x||px>=b.x+b.w||py<b.y||py>=b.y+b.h)continue;}else{int zx=b.w*CENTER_ZONE_PCT/200,zy=b.h*CENTER_ZONE_PCT/200;if(abs(dx)>zx||abs(dy)>zy)continue;}long d=(long)dx*dx+(long)dy*dy;if(d<bestD){bestD=d;best=i;}}return best;}
int decideButton(bool atRelease){int n=tsN;if(n==0)return findButton(lastRawX,lastRawY);if(atRelease&&n>4)n-=2;int cnt=n>5?5:n;int16_t ax[5],ay[5];for(int i=0;i<cnt;i++){ax[i]=tsx[n-cnt+i];ay[i]=tsy[n-cnt+i];}return findButton(medianOf(ax,cnt),medianOf(ay,cnt));}
void lockButton(int idx){TouchBtn& b=btns[idx];lockedId=b.id;lockedRepeated=false;tState=TS_LOCKED;tRepeatLast=millis();Serial.printf("[TOUCH] locked id=%d\n",lockedId);if(b.id>=BTN_KB_CHAR_BASE)drawKbButton(b.id,true);else if(!b.full){tft.drawRoundRect(b.x+2,b.y+2,b.w-4,b.h-4,5,YELLOW);tft.drawRoundRect(b.x+3,b.y+3,b.w-6,b.h-6,4,YELLOW);}}

void printStatus();
void handleButtonAction(int id){
  switch(id){
    case BTN_DASH_WIFI:if(wifiNeedPassword&&savedSsid.length()>0)openPasswordPrompt("Wi-Fi password rejected. Re-enter it.");else drawWiFiListScreen();return;
    case BTN_DASH_QR:drawQRScreen();return;
    case BTN_QR_ANY:case BTN_LIST_BACK:drawDashboardScreen();updateDashboardValues();return;
    case BTN_LIST_REFRESH:case BTN_KB_CANCEL:drawWiFiListScreen();return;
    case BTN_LIST_DISCONNECT:disconnectWiFi();return;
    case BTN_KB_SHOWHIDE:pwVisible=!pwVisible;updatePasswordBox();return;
    case BTN_KB_SHIFT:if(kbMode==0){unsigned long now=millis();if(shiftState==0)shiftState=1;else if(shiftState==1&&now-lastShiftTap<600)shiftState=2;else shiftState=0;lastShiftTap=now;}else kbMode=kbMode==1?2:1;drawKeyboardKeys();return;
    case BTN_KB_MODE:kbMode=kbMode==0?1:0;drawKeyboardKeys();return;
    case BTN_KB_DEL:kbDeleteChar();return;
    case BTN_KB_COMMA:kbTypeChar(',');return;case BTN_KB_SPACE:kbTypeChar(' ');return;case BTN_KB_PERIOD:kbTypeChar('.');return;case BTN_KB_CONNECT:connectToSelectedWiFi();return;
  }
  if(id>=BTN_NET_BASE&&id<BTN_NET_BASE+MAX_WIFI_LIST){int i=id-BTN_NET_BASE;if(i>=wifiCount)return;selectedSSID=wifiSSIDs[i];selectedOpen=wifiOpen[i];typedPassword="";kbMode=0;shiftState=0;kbBanner="";if(selectedOpen)connectToSelectedWiFi();else drawKeyboardScreen();return;}
  if(id>=BTN_KB_CHAR_BASE&&id<BTN_KB_CHAR_BASE+40){int r=(id-BTN_KB_CHAR_BASE)/10,c=(id-BTN_KB_CHAR_BASE)%10;if(r>3||c>=(int)strlen(kbGetRow(r)))return;char ch=kbGetChar(r,c);kbTypeChar(ch);if(kbMode==0&&shiftState==1&&ch>='A'&&ch<='Z'){shiftState=0;drawKeyboardKeys();}}
}

void checkTouch(){
  uint16_t tx=0,ty=0;bool touched=readTouch(tx,ty);unsigned long now=millis();
  if(touchDebug&&touched){static unsigned long lastDbg=0;if(now-lastDbg>100){lastDbg=now;uint16_t rx=0,ry=0;tft.getTouchRaw(&rx,&ry);Serial.printf("[TOUCH] raw %u,%u -> %u,%u\n",rx,ry,tx,ty);tft.fillCircle(tx,ty,3,RED);}}
  if(touched){tLastSeen=now;lastRawX=tx;lastRawY=ty;switch(tState){case TS_IDLE:if(now<tCooldownUntil){tState=TS_IGNORE;break;}tState=TS_DECIDING;tStart=now;tsN=0;tEpoch=btnEpoch;lockedId=-1;lockedRepeated=false;break;case TS_DECIDING:if(tEpoch!=btnEpoch){tState=TS_IGNORE;break;}if(now-tStart>=TOUCH_SETTLE_MS)pushSample(tx,ty);if(now-tStart>=TOUCH_STABLE_MS&&samplesStable(4)){int idx=decideButton(false);if(idx>=0){lockButton(idx);break;}}if(now-tStart>=TOUCH_DECISION_MS){int idx=decideButton(false);if(idx>=0)lockButton(idx);else tState=TS_IGNORE;}break;case TS_LOCKED:if(tEpoch!=btnEpoch){tState=TS_IGNORE;break;}if(lockedId==BTN_KB_DEL&&now-tStart>DEL_REPEAT_DELAY&&now-tRepeatLast>=DEL_REPEAT_MS){tRepeatLast=now;lockedRepeated=true;kbDeleteChar();}break;case TS_IGNORE:break;}return;}
  if(tState==TS_IDLE)return;if(now-tLastSeen<TOUCH_RELEASE_MS)return;TouchState st=tState;tState=TS_IDLE;tCooldownUntil=now+TOUCH_COOLDOWN_MS;if(tEpoch!=btnEpoch)return;unsigned long pressMs=tLastSeen-tStart;if(st==TS_LOCKED){int id=lockedId;lockedId=-1;if(id>=BTN_KB_CHAR_BASE)drawKbButton(id,false);if(!lockedRepeated)handleButtonAction(id);}else if(st==TS_DECIDING&&pressMs>=TOUCH_MIN_PRESS_MS){int idx=decideButton(true);if(idx>=0)handleButtonAction(btns[idx].id);}
}

// =====================================================================
// SENSORS + ORIGINAL ENERGY LOGIC + SUPABASE TRIGGER CADENCE
// =====================================================================
void readSensorsAndUpdate(){
  unsigned long now=millis();inaHealthTick();bool sdHold=((long)(sdHoldUntil-now)>0)||touchBusy();unsigned long sdInterval=(!sdReady&&sdFailCount>=SD_FAILS_BEFORE_SLOW)?SD_RETRY_SLOW_MS:SD_CHECK_MS;if(!sdHold&&now-lastSdCheckMs>=sdInterval){lastSdCheckMs=now;sdCheckAndMount();updateSdBadge();}if(now-lastReadMillis<1000)return;
  float dt_hours=(now-lastReadMillis)/3600000.0f;lastReadMillis=now;loopTick++;readDHTSensors();updateFanControl(d22_Temp,interiorTempValid); lastSampleTimestamp=getISOTimePH();
  bool solarNumbers=false;
  if(solarReady){float raw_V=0,rawS_A=0; // INA228 reads
      float solarVoltage=inaSolar.getBusVoltage();float rawCurrentA=inaSolar.getMilliAmpere()/1000.0f;(void)raw_V;(void)rawS_A;if(isfinite(solarVoltage)&&solarVoltage>=0&&isfinite(rawCurrentA)){solar_V=solarVoltage;solar_A=(fabs(rawCurrentA)<0.01)?0.0f:fabs(rawCurrentA);solar_W=solar_V*solar_A;solarToday_Wh+=solar_W*dt_hours;if(solar_W>SOLAR_TIMER_MIN_W)solarTimerSeconds+=(unsigned long)(dt_hours*3600.0f+0.5f);solarNumbers=true;}else{solar_V=NAN;solar_A=NAN;solar_W=NAN;}}else{solar_V=NAN;solar_A=NAN;solar_W=NAN;}(void)solarNumbers;
  if(battReady){float raw_V=inaBatt.getBusVoltage();float raw_A=inaBatt.getMilliAmpere()/1000.0f;if(isnan(raw_A)||!isfinite(raw_A)){raw_A=NAN;}if(isnan(raw_V)||!isfinite(raw_V)||raw_V<0||!isfinite(raw_A)){battReady=false;batt_V=NAN;batt_A=NAN;}else{if(fabs(raw_A)<0.02)raw_A=0;batt_A=-raw_A*currentCalFactor;batt_V=raw_V+VOLT_OFFSET+(batt_A*WIRE_DROP_R);}
    if(isfinite(batt_V)&&isfinite(batt_A)){
      // Original local coulomb display remains; Supabase percentage uses INA228 voltage table.
      if(batt_A>0){remaining_Ah-=batt_A*dt_hours;idleStartMillis=0;}else if(batt_A<0){remaining_Ah+=fabs(batt_A)*dt_hours*CHARGE_EFFICIENCY;idleStartMillis=0;}else{if(idleStartMillis==0)idleStartMillis=now;if(now-idleStartMillis>600000UL){remaining_Ah=remaining_Ah*0.95+voltageToAh(batt_V)*0.05;idleStartMillis=now;}}if(batt_V>=12.55&&fabs(batt_A)<0.50)remaining_Ah=BATT_CAPACITY_AH;remaining_Ah=constrain(remaining_Ah,0,BATT_CAPACITY_AH);
      float tableSoc,tableWh;batteryFromVoltage(batt_V,tableSoc,tableWh);soc_pct=tableSoc;
      total_W=fabs(batt_V*batt_A);netAppliance_W=0;systemState="SYSTEM OFF";
      if(batt_A < -0.20f){systemState="CHARGING";}else if(batt_A>0.20f){if(total_W>(INVERTER_IDLE_W+LOAD_DETECT_THRESH)){netAppliance_W=max(0.0f,total_W-INVERTER_IDLE_W);loadToday_Wh+=netAppliance_W*dt_hours;systemState="LOAD ACTIVE";}else systemState="INV IDLE";}
      float powerIn=0,powerOut=0;if(batt_A<0)powerIn=-batt_A*batt_V;if(batt_A>0)powerOut=batt_A*batt_V;cumulativeEnergyInputWh+=powerIn*dt_hours;cumulativeEnergyOutputWh+=powerOut*dt_hours;
    }else{total_W=NAN;netAppliance_W=NAN;systemState="SYSTEM OFF";}
  }
  checkDayRollover();if(now-lastSaveMillis>=60000){prefs.putFloat("rem_ah",remaining_Ah);saveTotals();lastSaveMillis=now;}if(sdReady&&!sdHold&&now-lastSdLogMs>=SD_LOG_INTERVAL_MS){lastSdLogMs=now;sdLogRow();}updateWifiHeader();updateSdBadge();updateDashboardValues();
}

// =====================================================================
// TOUCH CALIBRATION — original 5 point least squares
// =====================================================================
bool loadTouchCalibration(){if(prefs.getBytesLength("tcal2")!=sizeof(tcal))return false;float t[6];prefs.getBytes("tcal2",t,sizeof(t));for(int i=0;i<6;i++)if(isnan(t[i])||fabsf(t[i])>100.0f)return false;memcpy(tcal,t,sizeof(tcal));tcalValid=true;return true;}
bool calibrationHoldRequested(){tft.fillScreen(WHITE);putCentered(SCREEN_W/2,150,&fonts::FreeSans9pt7b,GRAY,"Hold the screen now to recalibrate touch");int run=0;for(int i=0;i<20;i++){uint16_t x,y;if(tft.getTouchRaw(&x,&y))run++;else run=0;if(run>=8)return true;delay(40);}return false;}
static int medianI(int* a,int n){for(int i=1;i<n;i++){int v=a[i],j=i-1;while(j>=0&&a[j]>v){a[j+1]=a[j];j--;}a[j+1]=v;}return a[n/2];}
static bool captureTouchPoint(int px,int py,int idx,int total,float& mx,float& my){tft.fillScreen(BLACK);char msg[48];snprintf(msg,sizeof msg,"Point %d of %d: touch CENTER of cross",idx+1,total);putCentered(SCREEN_W/2,6,&fonts::FreeSans9pt7b,WHITE,msg);tft.drawFastHLine(px-18,py,37,WHITE);tft.drawFastVLine(px,py-18,37,WHITE);tft.drawCircle(px,py,9,YELLOW);uint16_t x,y;while(tft.getTouchRaw(&x,&y))delay(10);delay(250);int run=0;while(run<3){if(tft.getTouchRaw(&x,&y))run++;else run=0;delay(8);}int sx[64],sy[64],n=0,gone=0;while(gone<4){if(tft.getTouchRaw(&x,&y)){gone=0;if(n<64){sx[n]=x;sy[n]=y;n++;}}else gone++;delay(8);}if(n<12)return false;int a=4,b=n-4,cnt=b-a;mx=(float)medianI(sx+a,cnt);my=(float)medianI(sy+a,cnt);tft.fillCircle(px,py,6,GREEN);delay(350);return true;}
static double det3(double a,double b,double c,double d,double e,double f,double g,double h,double i){return a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);}
static bool fitAxis(const float* rx,const float* ry,const float* s,int n,float* out){double Sxx=0,Sxy=0,Sx=0,Syy=0,Sy=0,b0=0,b1=0,b2=0;for(int i=0;i<n;i++){Sxx+=(double)rx[i]*rx[i];Sxy+=(double)rx[i]*ry[i];Sx+=rx[i];Syy+=(double)ry[i]*ry[i];Sy+=ry[i];b0+=(double)rx[i]*s[i];b1+=(double)ry[i]*s[i];b2+=s[i];}double D=det3(Sxx,Sxy,Sx,Sxy,Syy,Sy,Sx,Sy,n);if(fabs(D)<1e-6)return false;out[0]=(float)(det3(b0,Sxy,Sx,b1,Syy,Sy,b2,Sy,n)/D);out[1]=(float)(det3(Sxx,b0,Sx,Sxy,b1,Sy,Sx,b2,n)/D);out[2]=(float)(det3(Sxx,Sxy,b0,Sxy,Syy,b1,Sx,Sy,b2)/D);return true;}
void runTouchCalibration(){tState=TS_IDLE;tcalValid=false;tft.fillScreen(BLACK);putCentered(SCREEN_W/2,110,&fonts::FreeSansBold12pt7b,WHITE,"Touch calibration");putCentered(SCREEN_W/2,146,&fonts::FreeSans9pt7b,WHITE,"Press center of each cross");putCentered(SCREEN_W/2,170,&fonts::FreeSans9pt7b,WHITE,"Tap as you normally would");delay(1800);const int N=5;const int px[N]={30,450,30,450,240},py[N]={30,30,290,290,160};float rx[N],ry[N],sxs[N],sys[N];for(int attempt=0;attempt<4;attempt++){for(int i=0;i<N;i++){while(!captureTouchPoint(px[i],py[i],i,N,rx[i],ry[i])){tft.fillScreen(BLACK);putCentered(SCREEN_W/2,150,&fonts::FreeSansBold12pt7b,YELLOW,"Too short - press and hold");delay(900);}sxs[i]=px[i];sys[i]=py[i];}float fx[3],fy[3];bool ok=fitAxis(rx,ry,sxs,N,fx)&&fitAxis(rx,ry,sys,N,fy);float maxErr=999;if(ok){maxErr=0;for(int i=0;i<N;i++){float ex=fx[0]*rx[i]+fx[1]*ry[i]+fx[2]-px[i];float ey=fy[0]*rx[i]+fy[1]*ry[i]+fy[2]-py[i];float e=sqrtf(ex*ex+ey*ey);if(e>maxErr)maxErr=e;}}if(ok&&(maxErr<=14.0f||attempt==3)){tcal[0]=fx[0];tcal[1]=fx[1];tcal[2]=fx[2];tcal[3]=fy[0];tcal[4]=fy[1];tcal[5]=fy[2];tcalValid=true;prefs.putBytes("tcal2",tcal,sizeof(tcal));break;}delay(1500);}}

// =====================================================================
// SERIAL COMMANDS + SETUP + LOOP
// =====================================================================
void printStatus(){
  char list[64];Serial.println("---- STATUS ----");i2cScan(Wire,"solar",list,sizeof list);i2cScan(Wire1,"battery",list,sizeof list);Serial.printf("solar=%d batt=%d rtc=%d sd=%d\n",solarReady,battReady,rtcReady,sdReady);Serial.print("WiFi: ");Serial.println(WiFi.status()==WL_CONNECTED?WiFi.SSID():"not connected");Serial.print("BLE connected: ");Serial.println(bleClientConnected?"yes":"no");Serial.print("Provisioned monitor ID: ");Serial.println(configuredMonitorId);Serial.print("Heartbeat OK: ");Serial.println(lastHeartbeatSucceeded?"yes":"no");struct tm t;if(getLocalTimeSafe(&t)){char s[32];strftime(s,sizeof s,"%Y-%m-%d %H:%M:%S",&t);Serial.print("Time PH: ");Serial.println(s);}
}

void handleSerialCommands(){
  static char buf[64];static uint8_t n=0;while(Serial.available()){char c=Serial.read();if(c=='\r'||c=='\n'){buf[n]=0;n=0;if(buf[0]==0)continue;
      bool statusCmd=strcmp(buf,"status")==0;bool reconnectCmd=strcmp(buf,"reconnect")==0;bool resetCmd=strcmp(buf,"resetconfig")==0;
      if(buf[0]=='i'||statusCmd){printStatus();}else if(buf[0]=='c'){runTouchCalibration();drawDashboardScreen();updateDashboardValues();}else if(buf[0]=='x'){touchDebug=!touchDebug;Serial.printf("[TOUCH] debug %s\n",touchDebug?"ON":"OFF");}else if(buf[0]=='t'){int Y,M,D,h,m,s;if(sscanf(buf+1,"%d-%d-%d %d:%d:%d",&Y,&M,&D,&h,&m,&s)==6)setClockLocal(Y,M,D,h,m,s);else Serial.println("use t2026-12-06 14:30:00");}
      else if(reconnectCmd){if(wifiHaveSaved){WiFi.disconnect(false,false);WiFi.begin(savedSsid.c_str(),savedPass.c_str());wifiConnecting=true;wifiConnectStart=millis();Serial.println("Wi-Fi reconnect requested.");}else Serial.println("No saved Wi-Fi.");}else if(resetCmd){clearSavedConfig();}else if(buf[0]!='i')Serial.println("commands: i status c x t reconnect resetconfig");}else if(n<sizeof(buf)-1)buf[n++]=c;}
}

void setup(){
  pinMode(SD_CS,OUTPUT);digitalWrite(SD_CS,HIGH);pinMode(TFT_CS,OUTPUT);digitalWrite(TFT_CS,HIGH);pinMode(TOUCH_CS,OUTPUT);digitalWrite(TOUCH_CS,HIGH);Serial.begin(115200);delay(500);setenv("TZ","PST-8",1);tzset();initFanRelay();pinMode(DHT22_PIN,INPUT_PULLUP);pinMode(DHT11_PIN,INPUT_PULLUP);dht22.begin();dht11.begin();tft.init();tft.setRotation(1);tftReady=true;prefs.begin("adlawatt",false);
  {bool haveCal=loadTouchCalibration();if(!haveCal||calibrationHoldRequested())runTouchCalibration();}playWelcomeAnimation();bootLog("Display ready");
  Wire.begin(SDA_SOLAR_PIN,SCL_SOLAR_PIN,I2C_FREQ_HZ);Wire.setTimeOut(50);Wire1.begin(SDA_BATT_PIN,SCL_BATT_PIN,I2C_FREQ_HZ);Wire1.setTimeOut(50);delay(50);char list1[40],list2[40];int n1=i2cScan(Wire,"bus 21/22",list1,sizeof list1);int n2=i2cScan(Wire1,"bus 25/26",list2,sizeof list2);(void)n1;(void)n2;
  for(int i=0;i<4&&!solarReady;i++){solarReady=inaConfigure(inaSolar,SOLAR_SHUNT_OHMS,SOLAR_MAX_AMPS,"solar");if(!solarReady)delay(150);}bootLog(solarReady?"Solar INA228 found":"Solar INA228 NOT found",solarReady?BL_OK:BL_WARN);
#if USE_DS3231
  if(rtc.begin(&Wire)){rtcReady=true;Wire.setClock(I2C_FREQ_HZ);Wire.setTimeOut(50);uint32_t buildUtc=DateTime(F(__DATE__),F(__TIME__)).unixtime()-8UL*3600UL;uint32_t rtcUtc=rtc.now().unixtime();if(rtc.lostPower()||rtcUtc<buildUtc){rtc.adjust(DateTime(buildUtc));rtcUtc=buildUtc;}struct timeval tv={(time_t)rtcUtc,0};settimeofday(&tv,nullptr);bootLog("DS3231 loaded");}else bootLog("DS3231 NOT found",BL_WARN);
#else
  bootLog("Clock: internet time only",BL_INFO);
#endif
  for(int i=0;i<4&&!battReady;i++){battReady=inaConfigure(inaBatt,BATT_SHUNT_OHMS,BATT_MAX_AMPS,"battery");if(!battReady)delay(150);}bootLog(battReady?"Load INA228 found":"Load INA228 NOT found",battReady?BL_OK:BL_WARN);
  bootCount=prefs.getUInt("boot_cnt",0)+1;prefs.putUInt("boot_cnt",bootCount);currentCalFactor=prefs.getFloat("cal_fac",13.0);solarToday_Wh=prefs.getFloat("sol_wh",0);loadToday_Wh=prefs.getFloat("ld_wh",0);dayId=prefs.getInt("day_id",0);cumulativeEnergyInputWh=prefs.getFloat("cum_in",0);cumulativeEnergyOutputWh=prefs.getFloat("cum_out",0);solarTimerSeconds=prefs.getUInt("solar_sec",0);if(prefs.isKey("rem_ah"))remaining_Ah=prefs.getFloat("rem_ah",BATT_CAPACITY_AH);else if(battReady){float v=inaBatt.getBusVoltage();if(isfinite(v))remaining_Ah=voltageToAh(v+VOLT_OFFSET);}
  for(int i=0;i<3&&!sdReady;i++)sdCheckAndMount();readDHTSensors();setupBLE();loadSavedConfig();  // prefs already open; restore saved + provisioned Wi-Fi + monitor
  WiFi.persistent(false);WiFi.mode(WIFI_STA);WiFi.setTxPower(WIFI_POWER_11dBm);WiFi.setAutoReconnect(false);WiFi.onEvent(onWiFiEvent);if(wifiHaveSaved){WiFi.begin(savedSsid.c_str(),savedPass.c_str());wifiConnecting=true;wifiConnectStart=millis();sdHoldUntil=millis()+5000;}
  bool known;bool night=wantNight(known);applyTheme(known?night:false);drawDashboardScreen();lastReadMillis=millis();lastSaveMillis=millis();lastSdCheckMs=millis();lastInaProbeMs=millis();lastHeartbeatAttemptTime=millis();lastHeartbeatSucceeded=false;
}

void loop(){
  static unsigned long lastClockMs=0,lastTouchPoll=0,lastComponentReportMs=0;handleSerialCommands();processProvisioningPayload();
  if(millis()-lastTouchPoll>=8){lastTouchPoll=millis();checkTouch();}handleTimeSources();wifiManagerTick();updateThemeIfNeeded();unsigned long now=millis();if(now-lastClockMs>=200){lastClockMs=now;if(!touchBusy())updateClock();}
  readSensorsAndUpdate();

  bool currentlyConnected=WiFi.status()==WL_CONNECTED;if(wifiWasConnected&&!currentlyConnected){wifiWasConnected=false;wifiLostNotificationSent=false;Serial.println("Wi-Fi connection lost.");}if(currentlyConnected){wifiWasConnected=true;hasEverWifiConnected=true;wifiLostNotificationSent=false;} // working + BLE shared state
  if(configuredMonitorId>0&&hasSavedConfig&&!currentlyConnected&&bleClientConnected&&!provisioningInProgress){if(!wifiLostNotificationSent||millis()-lastWiFiLostNotify>=WIFI_LOST_NOTIFY_INTERVAL_MS){sendStatus("wifi_lost");wifiLostNotificationSent=true;lastWiFiLostNotify=millis();}}

  unsigned long currentHeartbeatInterval=lastHeartbeatSucceeded?HEARTBEAT_INTERVAL_MS:HEARTBEAT_RETRY_INTERVAL_MS;
  if(currentlyConnected&&hasSavedConfig&&configuredMonitorId>0&&!provisioningInProgress&&millis()-lastHeartbeatAttemptTime>=currentHeartbeatInterval){lastHeartbeatAttemptTime=millis();bool heartbeatResult=sendHeartbeat();lastHeartbeatSucceeded=heartbeatResult;if(heartbeatResult){lastHeartbeatTime=millis();Serial.println("[Heartbeat] Connection maintained.");}else Serial.println("[Heartbeat] Failed. Retrying in 1 second.");}
  if(currentlyConnected&&hasSavedConfig&&configuredMonitorId>0&&!provisioningInProgress&&(lastComponentReportMs==0||millis()-lastComponentReportMs>=COMPONENT_STATUS_INTERVAL_MS)){lastComponentReportMs=millis();reportAllComponentStatuses();}
  // Saved Wi-Fi reconnection remains managed by wifiManagerTick(); no second reconnect loop.
  delay(2);
}
