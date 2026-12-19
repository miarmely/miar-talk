<div align="center">

# MIAR Talk

**Real-time voice communication between the web and embedded devices.**

![Status: Active development](https://img.shields.io/badge/status-active%20development-orange)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet&logoColor=white)
![ESP32-S3](https://img.shields.io/badge/ESP32--S3-E7352C?logo=espressif&logoColor=white)
![WebSocket](https://img.shields.io/badge/transport-WebSocket-2563EB)

[Overview](#overview) · [Architecture](#architecture) · [Getting Started](#getting-started) · [Roadmap](#development-roadmap)

</div>

## Overview

**MIAR Talk** is a full-stack IoT project that connects web browsers and ESP32-based devices through a real-time audio relay. The goal is to build an internet-connected, push-to-talk intercom that bridges browser-based communication and physical devices.

The current prototype supports bidirectional, half-duplex voice communication between browsers and an ESP32-S3. The embedded device captures audio through an INMP441 digital microphone, plays incoming audio through a MAX98357A amplifier and speaker, and uses an HW-139 capacitive touch sensor for push-to-talk control. Audio is relayed through an ASP.NET Core WebSocket server.

> **Project status:** Active development — a functional two-way voice prototype with touch-to-talk control and a cloud-hosted HTTPS/WSS deployment. Production security and audio stability remain under development.

## Current Features

- **Browser-to-browser communication** — connected browser clients can exchange live voice.
- **Browser-to-ESP32 communication** — incoming voice is played through an I2S amplifier and speaker.
- **ESP32-to-browser communication** — the INMP441 captures voice and the firmware converts it to network-compatible PCM.
- **Capacitive push-to-talk control** — touch the HW-139 sensor to transmit; release it to listen. No serial commands are required.
- **Half-duplex embedded audio** — incoming speaker playback is suppressed while transmitting.
- **Cloud connectivity** — the backend is deployed using Docker and Coolify on Hetzner, with HTTPS and WSS support.
- **Push-to-talk web interface** — hold the talk button to transmit audio and release it to stop.
- **Real-time binary audio streaming** — fixed-size PCM frames are transmitted directly over WebSockets.
- **Multi-client audio relay** — the server forwards received binary data to other connected clients without sending it back to the originating connection.
- **Concurrent connection management** — a thread-safe client registry and a per-client send lock serialize outgoing WebSocket operations.
- **Embedded Wi-Fi connectivity** — ESP32 firmware connects to the relay and attempts to reconnect after disconnection.

## Architecture

The first prototype keeps the architecture intentionally lightweight. The backend forwards audio without decoding, transcoding or persisting it; each client handles its own audio processing.

```mermaid
flowchart LR
    A["Browser A<br/>Microphone · AudioWorklet"] <-->|"Binary WebSocket"| S["ASP.NET Core<br/>AudioRelayService"]
    S <-->|"Binary WebSocket"| B["Browser B<br/>Capture · Playback"]
    S <-->|"Binary WebSocket"| E["ESP32-S3<br/>PCM capture · playback"]
    MIC["INMP441<br/>Microphone"] -->|"I2S"| E
    TOUCH["HW-139<br/>Touch sensor"] -->|"GPIO"| E
    E -->|"I2S"| AMP["MAX98357A<br/>Amplifier"]
    AMP --> SP["4Ω Speaker"]

    classDef browser fill:#e8f1ff,stroke:#2563eb,color:#183153
    classDef server fill:#eee8ff,stroke:#7c3aed,color:#352060
    classDef hardware fill:#e6f5ee,stroke:#15803d,color:#14532d
    class A,B browser
    class S server
    class E,AMP,SP,MIC,TOUCH hardware
```

The ESP32 uses separate I2S peripherals for microphone capture and speaker playback. The touch sensor controls transmission, allowing the device to operate without serial commands.

### Audio protocol

| Property | Value |
| --- | --- |
| Transport | Binary WebSocket (`/ws`), WS locally or WSS remotely |
| Encoding | Signed 16-bit PCM, little-endian on supported clients |
| Sample rate | 16,000 Hz |
| Network audio channels | Mono |
| Frame duration | 20 ms |
| Samples per frame | 320 |
| Payload size | 640 bytes |
| Raw audio bitrate | 256 kbps (32 KB/s) per active stream, excluding overhead |

The browser's AudioWorklet converts floating-point microphone samples to 16-bit PCM. On the ESP32, each mono sample is duplicated into the left and right I2S slots, producing a 1,280-byte stereo playback buffer per received 640-byte network frame.

For microphone capture, the ESP32 reads 320 signed 32-bit I2S samples (1,280 bytes), shifts them into 16-bit PCM, applies configurable gain and clamps the result before transmitting a 640-byte frame.

The server does not alter the PCM payload. The current relay assumes that each small audio message arrives in a single receive operation.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Backend | C#, .NET 10, ASP.NET Core, native WebSockets |
| Frontend | HTML, CSS, JavaScript, Web Audio API, AudioWorklet |
| Firmware | C++, Arduino framework, PlatformIO, WebSocketsClient, ESP_I2S |
| Hardware | ESP32-S3, MAX98357A I2S amplifier, 4Ω 3W speaker, INMP441 I2S microphone, HW-139 touch sensor, HW-131 power module |
| Deployment | Docker, Docker Compose, Coolify, Hetzner Cloud, HTTPS/WSS |

The web interface is served directly by ASP.NET Core, so a separate frontend build step, Node.js runtime, database and message broker are not required for the current prototype.

## Project Structure

```text
MiarTalk/
├── MiarTalk.Api/
│   ├── Services/
│   │   └── AudioRelayService.cs  # Client management and audio relay
│   ├── wwwroot/
│   │   ├── index.html           # Push-to-talk interface
│   │   ├── app.js               # Connection, capture and playback
│   │   └── audio-processor.js   # PCM encoding and frame generation
│   ├── Program.cs              # Application configuration and /ws endpoint
│   ├── Dockerfile
│   └── MiarTalk.Api.csproj
├── MiarTalk.Firmware/
│   ├── src/
│   │   └── main.cpp             # Wi-Fi, WebSocket, I2S audio and touch control
│   └── platformio.ini          # ESP32 build and upload configuration
├── docker-compose.yml
├── MiarTalk.slnx
└── README.md
```

## Getting Started

### 1. Prerequisites

- .NET 10 SDK
- A modern browser that supports microphone access, AudioWorklet and a 16 kHz AudioContext
- VS Code with PlatformIO (or PlatformIO CLI) for firmware development
- A USB data cable and the ESP32-S3 hardware for embedded testing

The browser-to-browser demo does not require any hardware.

### 2. Run the backend

From the repository root:

```bash
dotnet run --project MiarTalk.Api --urls http://0.0.0.0:5000
```

Open [http://localhost:5000](http://localhost:5000).

For a browser-only test, bind to `http://localhost:5000` instead if LAN access is not needed.

### 3. Test browser-to-browser audio

1. Open the application in two browser tabs.
2. Click **Connect** in both tabs and allow microphone access.
3. Hold **Hold to Talk** in one tab and speak.
4. Listen in the other tab, then reverse the roles.

Use headphones or separate the microphone and speaker to reduce acoustic feedback.

### 4. Configure and upload the ESP32 firmware

Create a local `MiarTalk.Firmware/src/secrets.h` (or place it in the firmware include path) with your Wi-Fi credentials and server hostname:

```cpp
#pragma once

const char *WIFI_SSID = "YOUR_WIFI_SSID";
const char *WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char *SERVER_HOST = "YOUR_SERVER_HOST";
```

Keep `secrets.h` Git-ignored and never commit real credentials. Configure the transport in `main.cpp`:

| Setting | Local development | Remote deployment |
| --- | --- | --- |
| `SERVER_HOST` (in `secrets.h`) | Computer's LAN IPv4 address | Server hostname without scheme |
| `SERVER_PORT` | `5000` | `443` |
| `SERVER_PATH` | `/ws` | `/ws` |
| `SERVER_USE_SSL` | `false` | `true` |

For local development, connect the ESP32 and computer to the same trusted network. Do not use `localhost` or `0.0.0.0` as the ESP32 destination. Remote deployment allows clients on different networks to reach the same relay, subject to network access and server configuration.

The firmware uses the `esp32-s3-devkitc-1` PlatformIO environment. Update the upload and monitor ports in `platformio.ini` to match your computer (the prototype uses COM3).

```bash
cd MiarTalk.Firmware
pio run
pio run --target upload
pio device monitor
```

The serial monitor runs at 115200 baud. Once Wi-Fi and WebSocket connectivity are established, connect from the browser and transmit audio to the physical speaker. Touch and hold the HW-139 sensor to transmit from the ESP32 to the browser, then release to listen. The serial monitor is only needed for diagnostics.

### 5. Current hardware configuration

| MAX98357A signal | ESP32-S3 |
| --- | --- |
| BCLK | GPIO 5 |
| LRC / WS | GPIO 6 |
| DIN | GPIO 7 |
| VIN | Regulated 5V (HW-131) |
| GND | Common ground |

The amplifier requires a suitable regulated supply within its supported voltage and current limits. Verify the exact board pinout and available supply current before powering it. Connect the speaker across the amplifier's speaker output terminals, not to ground. 

| INMP441 signal | Connection |
| --- | --- |
| VDD | ESP32 3.3V |
| GND | Common ground |
| SCK | GPIO 15 |
| WS | GPIO 16 |
| SD | GPIO 17 |
| L/R | Common ground (left channel) |

| HW-139 signal | Connection |
| --- | --- |
| VCC | ESP32 3.3V |
| GND | Common ground |
| I/O | GPIO 18 |

The touch sensor operates in active-high momentary mode. The ESP32 uses `INPUT` for GPIO 18 and transmits while the pin reads `HIGH`.

The prototype powers the ESP32 through USB and the amplifier through the regulated 5V output of the HW-131. All grounds are shared. Power the microphone and touch sensor at 3.3V, never from the amplifier's 5V rail. Verify the regulated output and supply capacity before connecting hardware; do not connect separate positive supply rails together.

### 6. Cloud deployment

The backend is deployed on Hetzner using Coolify and Docker Compose. The reverse proxy provides HTTPS for the web interface and WSS for the `/ws` endpoint. The ESP32 connects using port 443 and `SERVER_USE_SSL = true`.

This is a development deployment, not a production-ready service. Restrict access to authorized testers until application-level authentication and TLS certificate verification are implemented and verified.

## Development Roadmap

- [x] Implement ASP.NET Core WebSocket audio relay
- [x] Build browser-based push-to-talk interface
- [x] Verify browser-to-browser voice communication
- [x] Establish ESP32 Wi-Fi and WebSocket connectivity
- [x] Assemble amplifier and speaker; verify browser-to-ESP32 playback
- [x] Integrate INMP441 microphone and ESP32-to-browser audio
- [x] Add HW-139 capacitive push-to-talk control
- [x] Verify two-way browser-to-ESP32 voice communication
- [x] Deploy backend with Docker, Coolify and HTTPS/WSS
- [ ] Improve audio buffering, volume and power stability
- [ ] Introduce device authentication, private channels and talk arbitration
- [ ] Verify firmware TLS certificate validation and harden remote access
- [ ] Add connection and transmission indicators
- [ ] Improve portable power and enclosure design

## Prototype Limitations

- The relay currently broadcasts to all other connected clients; there are no private channels or authenticated device identities.
- The server does not yet implement fragmented-message assembly, strict frame validation or independent bounded send queues.
- Audio is uncompressed and the playback buffering is basic. End-to-end latency and load have not been benchmarked.
- Browser microphone access requires a secure context (localhost or HTTPS). A phone accessing a plain HTTP LAN address cannot use the current microphone-dependent connection flow.
- The cloud deployment is currently a development prototype. WSS does not provide application-level authentication, and firmware certificate verification has not been established. Restrict access to trusted testers; do not use the relay for confidential conversations.
- Occasional audio distortion has been observed when speaking very close to the microphone. Gain, buffering and acoustic isolation require further testing.
- The embedded device operates in half-duplex mode; simultaneous transmission arbitration between clients is not implemented.

## Author

**Mert Akdemir** — Software Engineer

[GitHub](https://github.com/miarmely) · [mertakdemir.com](https://mertakdemir.com)

---

MIAR Talk is being developed incrementally, prioritizing a working end-to-end hardware prototype before introducing production-oriented infrastructure.
