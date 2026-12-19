const connectBtn = document.getElementById("connect");
const talkBtn = document.getElementById("talk");
const statusText = document.getElementById("status");

const SAMPLE_RATE = 16000;  // in Hz (Hertz)
const CHANNEL_COUNT = 1;

let socket;
let audioCtx;
let microphone;
let processor;
let stream;

let isTalking = false;
let nextPlaybackTime = 0;


// events of buttons
{
    // connect button
    connectBtn.onclick = async () => {
        connectBtn.disabled = true;

        try {
            // set "audio context"
            audioCtx = new AudioContext({
                sampleRate: SAMPLE_RATE
            });

            await audioCtx.resume();

            if (audioCtx.sampleRate !== SAMPLE_RATE)
                throw new Error(`${SAMPLE_RATE / 1000} kHz audio is not supported.`);


            // get "audio stream"
            stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1,
                    echoCancellation: true,
                    noiseSuppression: true
                }
            });


            // declare "custom audio-processor" to audio worklet
            await audioCtx.audioWorklet.addModule("/audio-processor.js");

            microphone = audioCtx.createMediaStreamSource(stream);
            processor = new AudioWorkletNode(audioCtx, "audio-processor");

            microphone.connect(processor);
            processor.connect(audioCtx.destination);


            // start "socket connection"
            const protocol = location.protocol === "https:" ? "wss:" : "ws:";

            socket = new WebSocket(`${protocol}//${location.host}/ws`);  // sends socket connection request to backend.
            socket.binaryType = "arraybuffer";

            socket.onopen = () => {
                statusText.textContent = "Connected";
                talkBtn.disabled = false;
            }

            socket.onclose = disconnect;
            socket.onerror = disconnect;

            socket.onmessage = (event) => {
                // TEMP !!!
                console.log("Received audio:", event.data.byteLength);

                if (!isTalking)
                    playAudio(event.data);
            }


            // set "audio processor"
            processor.port.onmessage = (event) => {
                // TEMP !!!
                console.log("Sending audio:", event.data.byteLength);

                // send "audio msg" to socket
                if (isTalking
                    && socket.readyState === WebSocket.OPEN)
                    socket.send(event.data.buffer);
            }
        }
        catch (error) {
            console.error(error);
            disconnect();
        }
    }


    // talk button
    talkBtn.onpointerdown = (event) => {
        talkBtn.setPointerCapture(event.pointerId);

        startTalking();
    }
    talkBtn.onpointerup = stopTalking;
    talkBtn.onpointercancel = stopTalking;
    talkBtn.onlostpointercapture = stopTalking;


    // window
    window.addEventListener("blur", stopTalking);
}


// functions
function startTalking() {
    if (socket?.readyState !== WebSocket.OPEN) return;

    isTalking = true;
    processor?.port.postMessage(true);

    talkBtn.classList.add("active");
    statusText.textContent = "Talking...";
}

function stopTalking() {
    isTalking = false;
    processor?.port.postMessage(false);

    talkBtn.classList.remove("active");

    if (socket?.readyState === WebSocket.OPEN)
        statusText.textContent = "Connected";
}

function playAudio(data) {
    // pre-checks
    if (data.byteLength !== 640) return;


    // create "audio buffer" from "audio context"
    const pcm = new Int16Array(data);

    const audioBuffer = audioCtx.createBuffer(
        CHANNEL_COUNT,
        pcm.length,
        SAMPLE_RATE
    );


    // populate "channels" of "audio buffer"
    const channel = audioBuffer.getChannelData(0);

    for (let i = 0; i < pcm.length; i++)
        channel[i] = pcm[i] / 32768;


    // create "audio buffer source"
    const source = audioCtx.createBufferSource();

    source.buffer = audioBuffer
    source.connect(audioCtx.destination)

    // set "nextPlaybackTime"
    if (nextPlaybackTime < audioCtx.currentTime)
        nextPlaybackTime = audioCtx.currentTime + 0.06;

    source.start(nextPlaybackTime);


    nextPlaybackTime += audioBuffer.duration;
}

function disconnect() {
    stopTalking();

    // close socket
    if (socket?.readyState === WebSocket.OPEN
        || socket?.readyState === WebSocket.CONNECTING) socket.close();


    // stop all tracks
    stream?.getTracks()
        .forEach(t => t.stop());


    // release "audio context"
    if (audioCtx
        && audioCtx.state !== "closed") audioCtx.close();


    // others
    nextPlaybackTime = 0;
    statusText.textContent = "Disconnected";
    connectBtn.disabled = false;
    talkBtn.disabled = true;
}