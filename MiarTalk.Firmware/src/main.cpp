#include <Arduino.h>
#include <WiFi.h>
#include <WebSocketsClient.h>
#include <ESP_I2S.h>

#include "secrets.h"

// variables
const uint16_t SERVER_PORT = 443;
const char *SERVER_PATH = "/ws";
const bool SERVER_USE_SSL = true;

const int SPEAKER_BCLK = 5;
const int SPEAKER_LRC = 6;
const int SPEAKER_DIN = 7;
const float SPEAKER_VOLUME = 0.5f;

const int SAMPLE_RATE = 16000; // 16 kHz

I2SClass speaker;
WebSocketsClient webSocket;

// custom functions
void playAudio(
    uint8_t *payload,
    size_t length)
{
    // pre-checks
    if (length != 640)
        return;

    // copy "raw PCM bytes" into "16-bit samples"
    int16_t monoSamples[320];
    int16_t stereoSamples[640];

    memcpy(monoSamples, payload, length);

    // start with %20 volume
    for (int i = 0; i < 320; i++)
    {
        int16_t sample = monoSamples[i] * SPEAKER_VOLUME;

        stereoSamples[i * 2] = sample;
        stereoSamples[(i * 2) + 1] = sample;
    }

    // write "received audio" to speaker
    size_t bytesWritten = speaker.write(
        reinterpret_cast<uint8_t *>(stereoSamples),
        sizeof(stereoSamples));

    if (bytesWritten != sizeof(stereoSamples))
        Serial.println("Incomplete audio playback!");
}

void onWebSocketEvent(
    WStype_t type,
    uint8_t *payload,
    size_t length)
{
    switch (type)
    {
    case WStype_CONNECTED:
        Serial.println("WebSocket connected!");
        break;

    case WStype_DISCONNECTED:
        Serial.println("WebSocket disconnected!");
        break;

    case WStype_BIN:
        playAudio(payload, length);
        break;

    case WStype_ERROR:
        Serial.println("WebSocket error!");
        break;

    default:
        break;
    }
}

void setupSpeaker()
{
    speaker.setPins(
        SPEAKER_BCLK,
        SPEAKER_LRC,
        SPEAKER_DIN);

    // if setup failed
    if (!speaker.begin(
            I2S_MODE_STD,
            SAMPLE_RATE,
            I2S_DATA_BIT_WIDTH_16BIT,
            I2S_SLOT_MODE_STEREO))
    {
        Serial.println("Speaker initialization failed!");

        while (true)
            delay(1000);
    }

    Serial.println("Speaker initialized!");
}

// built-in functions
void setup()
{
    Serial.begin(115200);
    delay(2000);

    setupSpeaker();

    // connect to WiFi
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    Serial.println("Connecting to WiFi...");

    while (WiFi.status() != WL_CONNECTED)
    {
        delay(500);
        Serial.print(".");
    }

    Serial.println("\nWiFi connected!");
    Serial.print("ESP32 IP: ");
    Serial.println(WiFi.localIP());

    // start "web socket" connection"
    if (SERVER_USE_SSL)
        webSocket.beginSSL(SERVER_HOST, SERVER_PORT, SERVER_PATH);

    else
        webSocket.begin(SERVER_HOST, SERVER_PORT, SERVER_PATH);

    webSocket.onEvent(onWebSocketEvent);
    webSocket.setReconnectInterval(3000);
}

void loop()
{
    webSocket.loop();
}