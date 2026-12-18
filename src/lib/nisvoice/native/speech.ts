import type { PluginListenerHandle } from '@capacitor/core';
import { isNativeApp } from './platform.ts';

export type SpeechSupportMode = 'capacitor' | 'web-speech' | 'none';

export interface VoiceCaptureOptions {
  language?: string;
  onPartial?: (text: string) => void;
  onFinal?: (text: string) => void;
  onError?: (message: string) => void;
  onStateChange?: (listening: boolean) => void;
}

export interface VoiceSessionHandle {
  stop: () => Promise<void>;
}

export interface CapacitorSpeechDriver {
  available: () => Promise<{ available: boolean }>;
  checkPermissions: () => Promise<{ speechRecognition: string }>;
  requestPermissions: () => Promise<{ speechRecognition: string }>;
  start: (options: {
    language: string;
    maxResults: number;
    partialResults: boolean;
    popup: boolean;
  }) => Promise<{ matches?: string[] } | undefined>;
  stop: () => Promise<void>;
  addListener: (
    eventName: 'partialResults' | 'listeningState',
    cb: (data: { matches?: string[]; status?: 'started' | 'stopped' }) => void
  ) => Promise<Pick<PluginListenerHandle, 'remove'>>;
}

const defaultCapacitorSpeechDriver: CapacitorSpeechDriver = {
  available: async () => {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    return SpeechRecognition.available();
  },
  checkPermissions: async () => {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    return SpeechRecognition.checkPermissions();
  },
  requestPermissions: async () => {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    return SpeechRecognition.requestPermissions();
  },
  start: async (opts) => {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    return SpeechRecognition.start(opts) as Promise<{ matches?: string[] } | undefined>;
  },
  stop: async () => {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    return SpeechRecognition.stop();
  },
  addListener: async (eventName, cb) => {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    return SpeechRecognition.addListener(
      eventName as never,
      cb as never
    ) as unknown as Pick<PluginListenerHandle, 'remove'>;
  },
};

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
}

type BrowserSpeechCtor = new () => BrowserSpeechRecognition;

function getBrowserSpeechCtor(): BrowserSpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechCtor;
    webkitSpeechRecognition?: BrowserSpeechCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function detectSpeechSupport(): SpeechSupportMode {
  if (isNativeApp()) return 'capacitor';
  if (getBrowserSpeechCtor()) return 'web-speech';
  return 'none';
}

function withTimeout(promise: Promise<unknown>, ms: number): Promise<void> {
  return Promise.race([
    promise.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ]);
}

export async function startCapacitorSpeechSession(
  options: VoiceCaptureOptions,
  driver: CapacitorSpeechDriver = defaultCapacitorSpeechDriver
): Promise<VoiceSessionHandle> {
  const language = options.language ?? 'en-IN';
  const avail = await driver.available();
  if (!avail.available) {
    throw new Error('Speech recognition is unavailable on this device.');
  }

  const perms = await driver.checkPermissions();
  if (perms.speechRecognition !== 'granted') {
    const requested = await driver.requestPermissions();
    if (requested.speechRecognition !== 'granted') {
      throw new Error('Microphone permission is required for voice capture.');
    }
  }

  let latestTranscript = '';
  let stopped = false;

  const partialHandle = await driver.addListener('partialResults', (data) => {
    const top = data?.matches?.[0]?.trim();
    if (top) {
      latestTranscript = top;
      options.onPartial?.(top);
    }
  });

  const cleanup = async () => {
    await partialHandle.remove().catch(() => {});
    await stateHandle.remove().catch(() => {});
  };

  const stateHandle = await driver.addListener('listeningState', (data) => {
    const active = data?.status === 'started';
    options.onStateChange?.(active);
    if (!active && !stopped) {
      stopped = true;
      void cleanup();
      if (latestTranscript.trim()) {
        options.onFinal?.(latestTranscript.trim());
      }
    }
  });

  options.onStateChange?.(true);
  try {
    // Note: Android SpeechRecognition.start({ partialResults: true }) resolves void (undefined)
    const res = await driver.start({
      language,
      maxResults: 3,
      partialResults: true,
      popup: false,
    });
    const finalMatch = res?.matches?.[0]?.trim();
    if (finalMatch) {
      latestTranscript = finalMatch;
      options.onPartial?.(finalMatch);
    }
  } catch (err) {
    stopped = true;
    await cleanup();
    options.onStateChange?.(false);
    throw err;
  }

  return {
    stop: async () => {
      if (stopped) return;
      stopped = true;
      try {
        // Native stop() in @capacitor-community/speech-recognition does not always call call.resolve()
        await withTimeout(driver.stop(), 350);
      } finally {
        await cleanup();
        options.onStateChange?.(false);
        if (latestTranscript.trim()) {
          options.onFinal?.(latestTranscript.trim());
        }
      }
    },
  };
}

export async function startVoiceCapture(
  options: VoiceCaptureOptions
): Promise<VoiceSessionHandle> {
  const language = options.language ?? 'en-IN';
  const mode = detectSpeechSupport();

  if (mode === 'capacitor') {
    return startCapacitorSpeechSession(options);
  }

  const SpeechCtor = getBrowserSpeechCtor();
  if (mode === 'web-speech' && SpeechCtor) {
    const recognition = new SpeechCtor();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let latestTranscript = '';
    let finalized = false;

    recognition.onstart = () => {
      options.onStateChange?.(true);
    };

    recognition.onresult = (event) => {
      let combined = '';
      let isFinalChunk = false;
      for (let i = 0; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript ?? '';
        combined += piece;
        if (event.results[i].isFinal) isFinalChunk = true;
      }
      latestTranscript = combined.trim();
      if (latestTranscript) {
        options.onPartial?.(latestTranscript);
      }
      if (isFinalChunk && latestTranscript) {
        finalized = true;
        options.onFinal?.(latestTranscript);
      }
    };

    recognition.onerror = (event) => {
      options.onStateChange?.(false);
      const errCode = event.error ?? 'unknown';
      if (errCode !== 'aborted' && errCode !== 'no-speech') {
        options.onError?.(`Voice input error: ${errCode}`);
      }
    };

    recognition.onend = () => {
      options.onStateChange?.(false);
      if (!finalized && latestTranscript) {
        finalized = true;
        options.onFinal?.(latestTranscript);
      }
    };

    recognition.start();
    return {
      stop: async () => {
        try {
          recognition.stop();
        } catch {
          // Already stopped
        }
        options.onStateChange?.(false);
      },
    };
  }

  throw new Error('Live voice input requires Chrome/Safari Speech API or the NisVoice mobile app.');
}
