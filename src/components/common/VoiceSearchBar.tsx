"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { filterSurahsByQuery } from "@/lib/quran/surahSearch";

interface VoiceSearchBarProps {
  query: string;
  onQueryChange: (val: string) => void;
  placeholder?: string;
  buildHref: (surahNumber: number, ayahNumber?: number | null) => string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  focusRingClass?: string;
}

async function decodeBlobTo16k(blob: Blob): Promise<Float32Array | null> {
  let ctx: AudioContext | null = null;
  try {
    const buf = await blob.arrayBuffer();
    ctx = new AudioContext();
    const decoded = await ctx.decodeAudioData(buf);
    const len = Math.max(1, Math.ceil(decoded.duration * 16000));
    const off = new OfflineAudioContext(1, len, 16000);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return rendered.getChannelData(0);
  } catch {
    return null;
  } finally {
    try {
      await ctx?.close();
    } catch {}
  }
}

export function VoiceSearchBar({
  query,
  onQueryChange,
  placeholder = "Search Surah or Ayah (e.g. Surah Mulk ayat 5, 36:33)...",
  buildHref,
  onKeyDown,
  focusRingClass = "focus:border-emerald-600 focus:ring-emerald-600",
}: VoiceSearchBarProps) {
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const [processingOffline, setProcessingOffline] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const webSpeechRef = useRef<any>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanup = () => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    try {
      webSpeechRef.current?.stop();
    } catch {}
    webSpeechRef.current = null;
    try {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
    } catch {}
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanup();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const handleTranscriptComplete = (rawText: string) => {
    const cleaned = rawText.replace(/[.,!?؟،]/g, " ").replace(/\s+/g, " ").trim();
    if (!cleaned) {
      setStatusMsg("No speech detected. Try again.");
      return;
    }
    onQueryChange(cleaned);
    setStatusMsg(null);

    const { filteredSurahs, ayahNumber } = filterSurahsByQuery(cleaned);
    if (filteredSurahs.length > 0) {
      const top = filteredSurahs[0];
      if (ayahNumber !== null && ayahNumber >= 1 && ayahNumber <= top.numberOfAyahs) {
        router.push(buildHref(top.number, ayahNumber));
      } else if (filteredSurahs.length === 1) {
        router.push(buildHref(top.number, null));
      }
    }
  };

  const startOfflineWhisperSearch = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof Worker === "undefined") {
      setStatusMsg("Offline voice search is not supported on this browser.");
      return;
    }

    try {
      setListening(true);
      setStatusMsg("Listening (Offline)... Tap mic to search");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };

      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setListening(false);

        if (!chunks.length) {
          setStatusMsg(null);
          return;
        }

        setProcessingOffline(true);
        setStatusMsg("Processing offline voice...");
        const audio = await decodeBlobTo16k(new Blob(chunks, { type: rec.mimeType }));
        if (!audio) {
          setProcessingOffline(false);
          setStatusMsg("Could not process audio.");
          return;
        }

        if (!workerRef.current) {
          workerRef.current = new Worker("/whisper-worker.js", { type: "module" });
        }

        const worker = workerRef.current;
        const onMessage = (ev: MessageEvent) => {
          const m = ev.data;
          if (m.type === "progress") {
            setStatusMsg(`Loading offline voice model (${Math.round(m.progress)}%)...`);
          } else if (m.type === "ready") {
            setStatusMsg("Transcribing offline...");
            worker.postMessage(
              { type: "transcribe", audio, language: "auto" },
              [audio.buffer as ArrayBuffer]
            );
          } else if (m.type === "result") {
            worker.removeEventListener("message", onMessage);
            setProcessingOffline(false);
            handleTranscriptComplete(m.text || "");
          } else if (m.type === "error") {
            worker.removeEventListener("message", onMessage);
            setProcessingOffline(false);
            setStatusMsg("Offline voice model not cached yet. Connect once to cache.");
          }
        };

        worker.addEventListener("message", onMessage);
        worker.postMessage({ type: "load" });
      };

      rec.start();
      // Auto-stop after 4.5 seconds for snappy search
      stopTimerRef.current = setTimeout(() => {
        try {
          if (rec.state !== "inactive") rec.stop();
        } catch {}
      }, 4500);
    } catch {
      setListening(false);
      setStatusMsg("Microphone permission denied.");
    }
  };

  const handleMicClick = () => {
    if (listening) {
      cleanup();
      setListening(false);
      return;
    }
    if (processingOffline) return;

    setStatusMsg(null);

    const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
    const w = typeof window !== "undefined" ? (window as any) : null;
    const SpeechCtor = w?.SpeechRecognition || w?.webkitSpeechRecognition;

    if (isOnline && SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        webSpeechRef.current = rec;
        rec.lang = "en-US";
        rec.continuous = false;
        rec.interimResults = true;

        let finalTranscript = "";
        setListening(true);
        setStatusMsg("Listening... Speak Surah & Ayah");

        rec.onresult = (e: any) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const res = e.results[i];
            if (res.isFinal) {
              finalTranscript += res[0].transcript + " ";
            } else {
              interim += res[0].transcript + " ";
            }
          }
          const live = (finalTranscript + interim).trim();
          if (live) onQueryChange(live);
        };

        rec.onerror = (e: any) => {
          setListening(false);
          webSpeechRef.current = null;
          if (e.error === "network") {
            void startOfflineWhisperSearch();
          } else if (e.error === "not-allowed" || e.error === "service-not-allowed") {
            setStatusMsg("Microphone permission denied.");
          } else if (e.error === "no-speech") {
            setStatusMsg("No speech detected.");
          }
        };

        rec.onend = () => {
          setListening(false);
          webSpeechRef.current = null;
          if (finalTranscript.trim()) {
            handleTranscriptComplete(finalTranscript);
          }
        };

        rec.start();
        return;
      } catch {
        setListening(false);
      }
    }

    void startOfflineWhisperSearch();
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-700/70">
          <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
          className={`w-full pl-10 ${
            query ? "pr-20" : "pr-12"
          } py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-white border border-[#ded5c0] text-sm sm:text-base text-[#112a1d] placeholder-[#6b8b7a] focus:outline-none focus:ring-1 shadow-[0_2px_10px_rgba(20,50,30,0.05)] transition-all ${focusRingClass}`}
        />

        <div className="absolute inset-y-0 right-0 pr-2 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                setStatusMsg(null);
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-700/60 hover:text-emerald-950 hover:bg-[#f4efe3] transition-colors cursor-pointer"
              title="Clear search"
              aria-label="Clear search"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={handleMicClick}
            disabled={processingOffline}
            title={listening ? "Stop voice search" : "Search by voice (Online & Offline)"}
            aria-label="Voice search"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              listening
                ? "bg-rose-600 text-white animate-pulse shadow-sm"
                : processingOffline
                ? "bg-amber-100 text-amber-800"
                : "bg-[#f4efe3] hover:bg-emerald-700 text-[#143323] hover:text-white border border-[#ded5c0]"
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
            </svg>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="text-[11px] font-semibold text-emerald-800 px-2 flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${listening ? "bg-rose-500 animate-ping" : "bg-emerald-600"}`} />
          <span>{statusMsg}</span>
        </div>
      )}
    </div>
  );
}
