import type { PluginListenerHandle } from '@capacitor/core';
import type { SupportedSpeechLocale } from '../types.ts';
import { isNativeApp } from './platform.ts';

export type SpeechSupportMode = 'capacitor' | 'web-speech' | 'none';

export const DEFAULT_BILINGUAL_SPEECH_LOCALE: SupportedSpeechLocale = 'en-IN';

export interface AutoLanguageDetectionSupport {
  supported: boolean;
  fallbackLocale: SupportedSpeechLocale;
  reason: string;
}

/**
 * Neither `@capacitor-community/speech-recognition` (single `RecognizerIntent.EXTRA_LANGUAGE` string
 * on Android / single `Locale` on iOS `SFSpeechRecognizer`) nor Web Speech API (`recognition.lang`)
 * exposes cross-locale auto-detection. `en-IN` is used by default because Google's Indian English
 * recognizer handles mixed Hindi-English code-switching far better than `en-US`/`en-GB`.
 */
export function detectAutoLanguageSupport(): AutoLanguageDetectionSupport {
  return {
    supported: false,
    fallbackLocale: DEFAULT_BILINGUAL_SPEECH_LOCALE,
    reason:
      'OS and browser speech bridges accept a single BCP-47 locale; Indian English (en-IN) is used by default for Hinglish code-switching.',
  };
}

export function resolveSpeechLocale(
  preferred?: SupportedSpeechLocale | null
): SupportedSpeechLocale {
  if (
    preferred === 'hi-IN' ||
    preferred === 'en-IN' ||
    preferred === 'en-US' ||
    preferred === 'en-GB'
  ) {
    return preferred;
  }
  return DEFAULT_BILINGUAL_SPEECH_LOCALE;
}

export interface VoiceCaptureOptions {
  language?: string;
  finalGraceMs?: number;
  pollIntervalMs?: number;
  onPartial?: (text: string) => void;
  onFinal?: (text: string) => void;
  onError?: (message: string) => void;
  onStateChange?: (listening: boolean) => void;
}

export interface ClassifiedSpeechError {
  message: string;
  isTransientCooldown: boolean;
}

export function classifySpeechError(err: unknown): ClassifiedSpeechError {
  const raw =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const lower = raw.toLowerCase();

  if (
    lower.includes('permission') ||
    lower.includes('not-allowed') ||
    lower.includes('denied')
  ) {
    return {
      message: 'Microphone permission is required for voice capture.',
      isTransientCooldown: false,
    };
  }
  if (lower.includes('unavailable')) {
    return {
      message: 'Speech recognition is unavailable on this device.',
      isTransientCooldown: false,
    };
  }
  if (lower.includes('audio recording') || lower.includes('audio-capture')) {
    return {
      message: 'Could not access microphone audio. Try again.',
      isTransientCooldown: false,
    };
  }
  if (
    lower.includes("didn't understand") ||
    lower.includes('no match') ||
    lower.includes('no speech') ||
    lower.includes('no-speech') ||
    lower.includes('busy') ||
    lower.includes('try again') ||
    lower.includes('client side error') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return {
      message: 'Give it a second and try again.',
      isTransientCooldown: true,
    };
  }
  return {
    message: raw.trim() || 'Could not start voice capture. Try again.',
    isTransientCooldown: false,
  };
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
  isListening?: () => Promise<{ listening: boolean }>;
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
  isListening: async () => {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    return SpeechRecognition.isListening();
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
  const language = resolveSpeechLocale(options.language as SupportedSpeechLocale | undefined);
  const graceMs = Math.max(0, options.finalGraceMs ?? 400);
  const pollIntervalMs = Math.max(25, options.pollIntervalMs ?? 350);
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
  let finalized = false;
  let manualStopStarted = false;
  let graceTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let pollInFlight = false;

  const partialHandle = await driver.addListener('partialResults', (data) => {
    if (finalized) return;
    const top = data?.matches?.[0]?.trim();
    if (top) {
      latestTranscript = top;
      options.onPartial?.(top);
    }
  });

  let stateHandle: Pick<PluginListenerHandle, 'remove'> | null = null;

  const cleanup = async () => {
    if (graceTimer) {
      clearTimeout(graceTimer);
      graceTimer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    await partialHandle.remove().catch(() => {});
    await stateHandle?.remove().catch(() => {});
  };

  const finalizeSession = async (emitCooldownErrorOnEmpty = false) => {
    if (finalized) return;
    finalized = true;
    stopped = true;
    await cleanup();
    options.onStateChange?.(false);
    const finalText = latestTranscript.trim();
    if (finalText) {
      options.onFinal?.(finalText);
    } else if (emitCooldownErrorOnEmpty) {
      options.onError?.(classifySpeechError('No match').message);
    }
  };

  stateHandle = await driver.addListener('listeningState', (data) => {
    if (finalized) return;
    const active = data?.status === 'started';
    options.onStateChange?.(active);
    if (!active && !stopped) {
      stopped = true;
      // Android SpeechRecognizer often emits the final onResults/partialResults ~150ms after onEndOfSpeech
      if (graceMs === 0) {
        void finalizeSession();
      } else {
        graceTimer = setTimeout(() => {
          void finalizeSession();
        }, graceMs);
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
    if (finalMatch && !finalized) {
      latestTranscript = finalMatch;
      options.onPartial?.(finalMatch);
    }

    // Android @capacitor-community/speech-recognition resolves `start({ partialResults: true })`
    // immediately and calls `call.reject("No match")` on an already-consumed callback if silence/error
    // happens before onEndOfSpeech. Poll `isListening()` so silent errors unlock UI instead of hanging.
    if (driver.isListening && !finalized && !stopped && !manualStopStarted) {
      pollTimer = setInterval(() => {
        if (finalized || stopped || manualStopStarted || pollInFlight || !driver.isListening) {
          return;
        }
        pollInFlight = true;
        void driver
          .isListening()
          .then((status) => {
            if (!status?.listening && !finalized && !stopped && !manualStopStarted) {
              stopped = true;
              if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
              }
              if (graceMs === 0) {
                void finalizeSession(true);
              } else {
                graceTimer = setTimeout(() => {
                  void finalizeSession(true);
                }, graceMs);
              }
            }
          })
          .catch(() => {})
          .finally(() => {
            pollInFlight = false;
          });
      }, pollIntervalMs);
    }
  } catch (err) {
    finalized = true;
    stopped = true;
    await cleanup();
    options.onStateChange?.(false);
    throw err;
  }

  return {
    stop: async () => {
      if (finalized || manualStopStarted) return;
      manualStopStarted = true;
      stopped = true;
      if (graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }
      try {
        // Native stop() in @capacitor-community/speech-recognition does not always call call.resolve();
        // keep partialResults alive briefly so trailing onResults chunks are still captured.
        await Promise.all([
          withTimeout(driver.stop(), Math.max(350, graceMs)),
          graceMs > 0
            ? new Promise<void>((resolve) => setTimeout(resolve, Math.min(graceMs, 150)))
            : Promise.resolve(),
        ]);
      } finally {
        await finalizeSession();
      }
    },
  };
}

export async function startVoiceCapture(
  options: VoiceCaptureOptions
): Promise<VoiceSessionHandle> {
  const language = resolveSpeechLocale(options.language as SupportedSpeechLocale | undefined);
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
      if (errCode !== 'aborted') {
        options.onError?.(classifySpeechError(errCode).message);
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
