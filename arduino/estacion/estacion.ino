// Estación de soldadura · E/S de la celda con un Arduino Mega 2560.
//
// Entradas de 24 V (sensores PNP y contactos) a través de un módulo optoacoplado PC817 de 24 V a 5 V:
// con señal, el transistor del optoacoplador conduce y el pin lee LOW (por eso se usa INPUT_PULLUP).
//   S1 Bernstein KCN-T12PS capacitivo → pin 22 (di1: placa en la entrada del puesto)
//   S2 Festo SIEN-M12NB inductivo     → pin 23 (di2: sujetador cerrado)
//   (S1 y S2 vienen en módulos Festo: borne Q del módulo → entrada del optoacoplador; 0V del módulo al 0 V
//   de la fuente de 24 V. Ver en la etiqueta del módulo cuál de Q1, Q2 o Q3 lleva la salida.)
//   S3 barrera Festo → pin 24 (di3: haz libre). Emisor SOEG-S-Q30-K-L (2 hilos: 24 V y 0 V) y receptor
//   SOEG-E-Q30-PS-K-2L, PNP de conmutación en OSCURO: da 24 V con el haz CORTADO. Por eso di3 se invierte.
//   No es un dispositivo de seguridad: con el cable del receptor cortado, di3 se lee como «haz libre».
//   S4 D2F-01       → pin 25 (di4: punta apoyada; contacto NA entre +24 V y la entrada)
//   Paro (contacto NC auxiliar) → pin 26 (con el hongo suelto llega 24 V: HIGH lógico = sin paro)
// Salidas: módulo de 4 relés de 5 V (activos en LOW en la mayoría de los módulos chinos: RELE_ACTIVO).
//   Torre verde → pin 30 · ámbar → 31 · roja → 32 · motor de la banda (12 V) → 33
// Servos SG90 (5 V de un reductor aparte, tierra común con el Arduino):
//   tope → pin 9 · sujetador → pin 10 · desviador → pin 11
//
// Protocolo por USB serie a 115200 baudios, una orden por línea:
//   PC → Arduino:  "DO <1-4> <0|1>"    torre (1 verde, 2 ámbar, 3 roja) y 4 = servo del tope abajo
//                  "BANDA <0|1>"       motor de la banda
//                  "SUJ <0|1>"         sujetador cerrado / abierto
//                  "DESV <OK|RECH>"    desviador
//                  "?"                 pide el estado
//   Arduino → PC:  "DI <di1> <di2> <di3> <di4> <paro>"   en cada cambio y cada 100 ms
//                  "OK <orden>" o "ERR <motivo>"
//
// SEGURIDAD: el paro de emergencia corta por cableado los 24 V de los actuadores y la fuente del brazo;
// este programa sólo lo informa. Además, si la PC no envía nada en 500 ms, o el paro está pulsado, el
// Arduino detiene la banda, abre el sujetador y deja la torre en rojo (estado seguro).
// SIN PROBAR CON HARDWARE.

#include <Servo.h>

const uint8_t PIN_DI[4] = {22, 23, 24, 25};
const uint8_t PIN_PARO = 26;
const uint8_t PIN_TORRE[3] = {30, 31, 32};
const uint8_t PIN_BANDA = 33;
const uint8_t PIN_TOPE = 9, PIN_SUJ = 10, PIN_DESV = 11;
const bool RELE_ACTIVO = LOW;              // cambiar a HIGH si el módulo de relés es activo en alto
const int TOPE_ARRIBA = 70, TOPE_ABAJO = 0, SUJ_ABIERTO = 0, SUJ_CERRADO = 50, DESV_OK = 30, DESV_RECH = -30;   // ±30°: la compuerta no toca las barandas de la rampa
const unsigned long VIGIA_MS = 500, REPORTE_MS = 100, ANTIRREBOTE_MS = 5;

Servo tope, sujetador, desviador;
uint8_t entradas = 0, crudo = 0;
unsigned long ultimoMensaje = 0, ultimoReporte = 0, cambio = 0;
bool seguro = true;
String linea;

void rele(uint8_t pin, bool on) { digitalWrite(pin, on ? RELE_ACTIVO : !RELE_ACTIVO); }
int grados(int g) { return constrain(90 + g, 0, 180); }   // 0° lógico = 90° del servo

uint8_t leer() {
  uint8_t v = 0;
  for (uint8_t i = 0; i < 4; i++) if (digitalRead(PIN_DI[i]) == LOW) v |= 1 << i;
  v ^= 1 << 2;                                              // di3: el receptor S3 da 24 V con el haz cortado
  if (digitalRead(PIN_PARO) == HIGH) v |= 1 << 4;          // bit 4: paro pulsado (se perdió el NC)
  return v;
}

void reportar() {
  Serial.print("DI");
  for (uint8_t i = 0; i < 5; i++) { Serial.print(' '); Serial.print((entradas >> i) & 1); }
  Serial.println();
  ultimoReporte = millis();
}

void estadoSeguro() {
  rele(PIN_BANDA, false);
  rele(PIN_TORRE[0], false); rele(PIN_TORRE[1], false); rele(PIN_TORRE[2], true);
  sujetador.write(grados(SUJ_ABIERTO));
  seguro = true;
}

void orden(String s) {
  s.trim();
  if (s == "?") { reportar(); return; }
  if (entradas & (1 << 4)) { Serial.println("ERR paro pulsado"); return; }
  int a = s.indexOf(' ');
  String cmd = a < 0 ? s : s.substring(0, a), arg = a < 0 ? "" : s.substring(a + 1);
  seguro = false;
  if (cmd == "DO") {
    int n = arg.substring(0, 1).toInt(), v = arg.substring(2).toInt();
    if (n >= 1 && n <= 3) rele(PIN_TORRE[n - 1], v);
    else if (n == 4) tope.write(grados(v ? TOPE_ABAJO : TOPE_ARRIBA));
    else { Serial.println("ERR salida"); return; }
  } else if (cmd == "BANDA") rele(PIN_BANDA, arg.toInt());
  else if (cmd == "SUJ") sujetador.write(grados(arg.toInt() ? SUJ_CERRADO : SUJ_ABIERTO));
  else if (cmd == "DESV") desviador.write(grados(arg == "RECH" ? DESV_RECH : DESV_OK));
  else { Serial.println("ERR orden"); return; }
  Serial.print("OK "); Serial.println(s);
}

void setup() {
  Serial.begin(115200);
  for (uint8_t i = 0; i < 4; i++) pinMode(PIN_DI[i], INPUT_PULLUP);
  pinMode(PIN_PARO, INPUT_PULLUP);
  for (uint8_t i = 0; i < 3; i++) { pinMode(PIN_TORRE[i], OUTPUT); rele(PIN_TORRE[i], false); }
  pinMode(PIN_BANDA, OUTPUT); rele(PIN_BANDA, false);
  tope.attach(PIN_TOPE); sujetador.attach(PIN_SUJ); desviador.attach(PIN_DESV);
  tope.write(grados(TOPE_ARRIBA)); desviador.write(grados(DESV_OK));
  estadoSeguro();
  entradas = crudo = leer();
  reportar();
}

void loop() {
  // Entradas con antirrebote: un cambio vale si se mantiene ANTIRREBOTE_MS.
  uint8_t v = leer();
  if (v != crudo) { crudo = v; cambio = millis(); }
  if (crudo != entradas && millis() - cambio >= ANTIRREBOTE_MS) { entradas = crudo; reportar(); }
  if (millis() - ultimoReporte >= REPORTE_MS) reportar();

  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') { ultimoMensaje = millis(); orden(linea); linea = ""; }
    else if (c != '\r' && linea.length() < 40) linea += c;
  }

  // Vigía: sin mensajes de la PC, o con el paro pulsado, todo al estado seguro.
  if (!seguro && (millis() - ultimoMensaje > VIGIA_MS || (entradas & (1 << 4)))) estadoSeguro();
}
