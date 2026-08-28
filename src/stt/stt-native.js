/**
 * Native STT Bridge for macOS
 * Uses system speech recognition via Electron main process
 */

const { spawn } = require('child_process');
const { ipcMain } = require('electron');

class NativeSTT {
    constructor() {
        this.listening = false;
        this.process = null;
        this.callbacks = {
            onResult: null,
            onError: null,
            on Listening: null
        };
    }

    /**
     * Start native speech recognition (macOS)
     */
    start(options = {}) {
        if (this.listening) {
            console.warn('⚠️ STT already listening');
            return;
        }

        console.log('🎙️ Starting native STT...');
        this.listening = true;

        // Use macOS built-in speech recognition via Swift
        // This requires a helper script or direct API call
        this.startNativeRecognition(options);
    }

    /**
     * Start native macOS speech recognition
     */
    startNativeRecognition(options) {
        // Method 1: Use 'say' command for TTS (not STT)
        // Method 2: Use custom Swift helper for STT
        // Method 3: Use Whisper.cpp for offline STT
        
        // For now, we'll use a simple approach with Python + SpeechRecognition
        // (assuming Python is installed on macOS)
        
        try {
            // Try using Python SpeechRecognition library
            const pythonScript = `
import speech_recognition as sr
import sys
import json

recognizer = sr.Recognizer()
mic = sr.Microphone()

try:
    with mic as source:
        recognizer.adjust_for_ambient_noise(source, duration=0.5)
        print(json.dumps({"status": "listening"}), flush=True)
        
        while True:
            try:
                audio = recognizer.listen(source, timeout=2, phrase_time_limit=10)
                text = recognizer.recognize_google(audio)
                print(json.dumps({"transcript": text}), flush=True)
            except sr.WaitTimeoutError:
                pass
            except sr.UnknownValueError:
                print(json.dumps({"error": "no_speech"}), flush=True)
            except sr.RequestError as e:
                print(json.dumps({"error": "network", "message": str(e)}), flush=True)
            except KeyboardInterrupt:
                break
except Exception as e:
    print(json.dumps({"error": "fatal", "message": str(e)}), flush=True)
    sys.exit(1)
`;

            this.process = spawn('python3', ['-c', pythonScript], {
                stdio: ['ignore', 'pipe', 'pipe']
            });

            this.process.stdout.on('data', (data) => {
                try {
                    const message = JSON.parse(data.toString().trim());
                    this.handleMessage(message);
                } catch (error) {
                    console.error('Failed to parse STT output:', error);
                }
            });

            this.process.stderr.on('data', (data) => {
                console.error('STT stderr:', data.toString());
            });

            this.process.on('close', (code) => {
                console.log(`STT process exited with code ${code}`);
                this.listening = false;
            });

            console.log('✅ Native STT process started');
            
            if (this.callbacks.onListening) {
                this.callbacks.onListening();
            }

        } catch (error) {
            console.error('❌ Failed to start native STT:', error);
            this.listening = false;
            
            if (this.callbacks.onError) {
                this.callbacks.onError({
                    error: 'initialization_failed',
                    message: error.message
                });
            }
        }
    }

    /**
     * Handle incoming messages from STT process
     */
    handleMessage(message) {
        if (message.status === 'listening') {
            console.log('🎤 Listening for speech...');
        } else if (message.transcript) {
            console.log('📝 Transcript:', message.transcript);
            
            if (this.callbacks.onResult) {
                this.callbacks.onResult({
                    transcript: message.transcript,
                    isFinal: true
                });
            }
        } else if (message.error) {
            console.error('❌ STT Error:', message.error, message.message || '');
            
            if (this.callbacks.onError) {
                this.callbacks.onError({
                    error: message.error,
                    message: message.message || ''
                });
            }
        }
    }

    /**
     * Stop speech recognition
     */
    stop() {
        if (!this.listening) {
            return;
        }

        console.log('🛑 Stopping native STT...');
        
        if (this.process) {
            this.process.kill();
            this.process = null;
        }
        
        this.listening = false;
    }

    /**
     * Register callbacks
     */
    on(event, callback) {
        if (event === 'result') {
            this.callbacks.onResult = callback;
        } else if (event === 'error') {
            this.callbacks.onError = callback;
        } else if (event === 'listening') {
            this.callbacks.onListening = callback;
        }
    }
}

// IPC Handler for_renderer communication
function setupSTTIPC() {
    const stt = new NativeSTT();

    ipcMain.handle('stt-start', async (event, options) => {
        try {
            stt.on('result', (data) => {
                event.sender.send('stt-result', data);
            });
            
            stt.on('error', (error) => {
                event.sender.send('stt-error', error);
            });
            
            stt.on('listening', () => {
                event.sender.send('stt-listening');
            });
            
            stt.start(options);
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('stt-stop', async () => {
        try {
            stt.stop();
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });
}

module.exports = {
    NativeSTT,
    setupSTTIPC
};
