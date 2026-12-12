#include <string.h>

// Arduino Uno wiring:
// A2: button connected to GND when pressed (internal pull-up enabled)
// A0 and A4: LEDs
// A1: one-wire ultrasonic sensor (shared trigger/echo signal)
// A5: active-HIGH DC motor driver input (do not connect a motor directly)
const uint8_t BUTTON_PIN = A2;
const uint8_t LED_1_PIN = A0;
const uint8_t LED_2_PIN = A4;
const uint8_t ULTRASONIC_PIN = A1;
const uint8_t MOTOR_PIN = A5;

const int MOTOR_RUN_THRESHOLD_CM = 10;
const unsigned long LED_ON_TIME_MS = 2000;
const unsigned long BUTTON_DEBOUNCE_MS = 35;
const unsigned long SENSOR_INTERVAL_MS = 200;
const unsigned long ECHO_TIMEOUT_US = 30000;
const unsigned long MOTOR_PULSE_TEST_MS = 1000;
bool rawButtonPressed = false;
bool stableButtonPressed = false;
bool trackingDistance = false;
bool ledTimerActive = false;
bool motorRunning = false;
bool motorPulseTestActive = false;
unsigned long ledStartedAt = 0;
unsigned long lastSensorReadAt = 0;
unsigned long buttonChangedAt = 0;
unsigned long motorPulseStartedAt = 0;

char serialCommand[16];
uint8_t serialCommandLength = 0;

// Return -1 when no echo is received.
// This expects a one-wire ultrasonic module with a shared SIG pin.
int readDistanceCm() {
  pinMode(ULTRASONIC_PIN, OUTPUT);
  digitalWrite(ULTRASONIC_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(ULTRASONIC_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(ULTRASONIC_PIN, LOW);

  pinMode(ULTRASONIC_PIN, INPUT);
  const unsigned long echoTime = pulseIn(ULTRASONIC_PIN, HIGH, ECHO_TIMEOUT_US);
  if (echoTime == 0) {
    return -1;
  }
  return static_cast<int>(echoTime * 0.0343 / 2.0);
}

void setMotorRunning(bool shouldRun) {
  if (motorRunning == shouldRun) {
    return;
  }
  motorRunning = shouldRun;
  digitalWrite(MOTOR_PIN, shouldRun ? HIGH : LOW);
  Serial.println(shouldRun ? F("MOTOR,ON") : F("MOTOR,OFF"));
}

void startSequence() {
  digitalWrite(LED_1_PIN, HIGH);
  digitalWrite(LED_2_PIN, HIGH);
  ledStartedAt = millis();
  ledTimerActive = true;

  trackingDistance = true;
  motorPulseTestActive = false;
  setMotorRunning(false);
  lastSensorReadAt = 0;

  Serial.println(F("RUN,START"));
  Serial.println(F("LED,ON"));
}

void stopSequence() {
  trackingDistance = false;
  ledTimerActive = false;
  motorPulseTestActive = false;
  setMotorRunning(false);
  digitalWrite(LED_1_PIN, LOW);
  digitalWrite(LED_2_PIN, LOW);
  Serial.println(F("MOTOR,OFF"));
  Serial.println(F("LED,OFF"));
  Serial.println(F("RUN,STOP,MANUAL"));
}

void handleSerialCommands() {
  while (Serial.available() > 0) {
    const char incoming = static_cast<char>(Serial.read());
    if (incoming == '\r') {
      continue;
    }
    if (incoming == '\n') {
      serialCommand[serialCommandLength] = '\0';
      if (strcmp(serialCommand, "TEST") == 0) {
        startSequence();
      } else if (strcmp(serialCommand, "STOP") == 0) {
        stopSequence();
      } else if (strcmp(serialCommand, "MOTOR_PULSE") == 0 && !trackingDistance) {
        motorPulseTestActive = true;
        motorPulseStartedAt = millis();
        setMotorRunning(true);
        Serial.println(F("MOTORTEST,START"));
      }
      serialCommandLength = 0;
    } else if (serialCommandLength < sizeof(serialCommand) - 1) {
      serialCommand[serialCommandLength++] = incoming;
    } else {
      serialCommandLength = 0;
    }
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_1_PIN, OUTPUT);
  pinMode(LED_2_PIN, OUTPUT);
  pinMode(MOTOR_PIN, OUTPUT);
  digitalWrite(LED_1_PIN, LOW);
  digitalWrite(LED_2_PIN, LOW);
  digitalWrite(MOTOR_PIN, LOW);

  rawButtonPressed = digitalRead(BUTTON_PIN) == LOW;
  stableButtonPressed = rawButtonPressed;
  buttonChangedAt = millis();

  Serial.println(F("READY"));
  Serial.println(stableButtonPressed ? F("BUTTON,ON") : F("BUTTON,OFF"));
}

void loop() {
  handleSerialCommands();

  const unsigned long now = millis();
  const bool currentButtonPressed = digitalRead(BUTTON_PIN) == LOW;
  if (currentButtonPressed != rawButtonPressed) {
    rawButtonPressed = currentButtonPressed;
    buttonChangedAt = now;
  }
  if (now - buttonChangedAt >= BUTTON_DEBOUNCE_MS &&
      stableButtonPressed != rawButtonPressed) {
    stableButtonPressed = rawButtonPressed;
    Serial.println(stableButtonPressed ? F("BUTTON,ON") : F("BUTTON,OFF"));
    if (stableButtonPressed) {
      startSequence();
    }
  }

  if (ledTimerActive && now - ledStartedAt >= LED_ON_TIME_MS) {
    digitalWrite(LED_1_PIN, LOW);
    digitalWrite(LED_2_PIN, LOW);
    ledTimerActive = false;
    Serial.println(F("LED,OFF"));
  }

  if (motorPulseTestActive && now - motorPulseStartedAt >= MOTOR_PULSE_TEST_MS) {
    motorPulseTestActive = false;
    setMotorRunning(false);
    Serial.println(F("MOTORTEST,DONE"));
  }

  if (now - lastSensorReadAt >= SENSOR_INTERVAL_MS) {
    lastSensorReadAt = now;
    const int distanceCm = readDistanceCm();
    if (distanceCm < 0) {
      Serial.println(F("DIST,NO_ECHO"));
    } else {
      Serial.print(F("DIST,"));
      Serial.println(distanceCm);
    }

    if (trackingDistance) {
      if (distanceCm < 0) {
        // No valid measurement: stop the motor until a reading returns.
        setMotorRunning(false);
      } else {
        // Keep monitoring: run again if the object moves back beyond the threshold.
        setMotorRunning(distanceCm >= MOTOR_RUN_THRESHOLD_CM);
      }
    }
  }
}
