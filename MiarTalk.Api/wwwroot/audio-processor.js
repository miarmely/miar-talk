/**
 * Converts the browser's floating-point audio samples 
 * into 16-bit PCM(Pulse-Code Modulation) samples.
 */
class AudioProcessor extends AudioWorkletProcessor {
    constructor() {
        super();

        this.buffer = new Int16Array(320);
        this.offset = 0;
        this.isTalking = false;

        this.port.onmessage = (event) => {
            this.isTalking = event.data
            this.offset = 0;
        };
    }

    process(inputs) {
        const input = inputs[0]?.[0];

        if (!input
            || !this.isTalking) return true;

        for (let i = 0; i < input.length; i++) {
            // sample will be between "-1" and "1"
            const sample = Math.max(
                -1,
                Math.min(1, input[i])
            );


            // add sample to buffer
            this.buffer[this.offset++] = (sample < 0 ?
                sample * 32768
                : sample * 32767
            );


            // when buffer is fulled
            if (this.offset == this.buffer.length) {
                const bufferData = this.buffer.slice();

                this.port.postMessage(bufferData);
                this.offset = 0;
            }
        }

        return true;
    }
}

registerProcessor("audio-processor", AudioProcessor);