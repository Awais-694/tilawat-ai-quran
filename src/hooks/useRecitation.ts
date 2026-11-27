import { useCallback, useMemo, useRef, useState } from "react";
import { matchMany, skipEmpty } from "@/lib/quran/matcher";
import { wordsOf, MUQATTA_AT, MUQATTA_AT_FORMS, collapseMuqattaat } from "@/lib/quran/normalize";
import type { WordToken } from "@/types/quran";

// Recitation ka markazi hook: speech results ko matcher se guzaar kar
// WordToken states update karta hai. UI sirf is hook ki state parhti hai.
//
// Final results -> permanent reveal (ya galti record)
// Interim results -> live preview (galti par reveal nahi)

const BASMALA_WORDS = new Set(["بسم", "باسم", "سم", "الله", "الرحمن", "الرحمان", "الرحيم"]);

function looksLikeBasmalaStart(words: string[]): boolean {
  if (words.length === 0) return false;
  const w0 = words[0];
  if (w0 === "بسم" || w0 === "باسم" || w0 === "سم") return true;
  if (words.length >= 2 && BASMALA_WORDS.has(w0) && BASMALA_WORDS.has(words[1])) return true;
  return false;
}

export function useRecitation(tokens: WordToken[], initialRevealed: number = 0) {
  const expected = useMemo(() => tokens.map((t) => t.normalized), [tokens]);
  const expectedForms = useMemo(() => tokens.map((t) => t.forms ?? []), [tokens]);
  // Basmala ke lafz shuru me hain (ayahNumber === 0); user aksar ayat 1 se shuru
  // karta hai — is liye itne lafz skip kiye ja sakte hain.
  const basmalaLen = useMemo(() => {
    let n = 0;
    while (n < tokens.length && tokens[n].ayahNumber === 0) n++;
    return n;
  }, [tokens]);
  const [revealed, setRevealed] = useState(initialRevealed);
  const [displayRevealed, setDisplayRevealed] = useState(initialRevealed);
  const [wrongWords, setWrongWords] = useState<string[]>([]);
  const [lastHeard, setLastHeard] = useState("");
  const processedFinalWords = useRef(0);
  // Muqatta'at carry: trailing letter names of an incomplete spelled-out
  // sequence (e.g. ["الف","لام"] when the user paused before "ميم").
  // They are NOT mistakes — the next batch may complete the sequence.
  const carryRef = useRef<string[]>([]);
  // revealed ka ref mirror — tez peeche aane wale results purani closure se
  // ghalat position par match na karein ya progress overwrite na karein.
  const revealedRef = useRef(initialRevealed);
  // Track the committed position at the start of the current interim utterance so
  // growing interim transcripts ("قل" -> "قل هو" -> "قل هو الله") never re-match
  // earlier words against upcoming identical words in the next ayah.
  const interimBaseRef = useRef(initialRevealed);
  const lastInterimLiveRef = useRef(initialRevealed);
  const prevInterimWordsRef = useRef<string[]>([]);

  const setInitialProgress = useCallback((n: number) => {
    revealedRef.current = n;
    interimBaseRef.current = n;
    lastInterimLiveRef.current = n;
    prevInterimWordsRef.current = [];
    setRevealed(n);
    setDisplayRevealed(n);
  }, []);

  const jumpToProgress = useCallback((n: number) => {
    revealedRef.current = n;
    interimBaseRef.current = n;
    lastInterimLiveRef.current = n;
    prevInterimWordsRef.current = [];
    setRevealed(n);
    setDisplayRevealed(n);
    processedFinalWords.current = 0;
    carryRef.current = [];
  }, []);

  const handleResult = useCallback(
    (finalText: string, interimText: string, interimAlts?: string[]) => {
      const finalWords = wordsOf(finalText);
      const rawNew = finalWords.slice(processedFinalWords.current);
      let committed = revealedRef.current;

      if (rawNew.length > 0 || carryRef.current.length > 0) {
        const finalInput = [...carryRef.current, ...rawNew];
        // Candidate start positions: only allow skipping Basmala if at the very beginning AND user is not reciting Basmala
        const starts: number[] =
          committed === 0 && basmalaLen > 0 && !looksLikeBasmalaStart(finalInput)
            ? [0, basmalaLen]
            : [committed];
        // Har candidate ke liye: muqatta'at (e.g. الم, يس) ke liye bole gaye
        // harfon ke naam ("الف لام ميم", "یا سین", ya single alias "یٰسین") ko mushaf token me collapse karo.
        const procFor = (s: number): { proc: string[]; carryAfter: string[] } => {
          const input = [...carryRef.current, ...rawNew];
          const pos = skipEmpty(expected, s);
          const tok = pos < expected.length ? expected[pos] : "";
          if (tok && (MUQATTA_AT[tok] || MUQATTA_AT_FORMS[tok])) {
            const res = collapseMuqattaat(input, tok);
            return { proc: res.words, carryAfter: res.carry };
          }
          return { proc: input, carryAfter: [] };
        };
        // Jeetne wali position woh jahan SAB SE ZYADA NAYE lafz match hon
        let best: { revealed: number; wrongWords: string[] } | null = null;
        let bestNew = -1;
        let bestCarry: string[] = [];
        let carriedOnly: string[] | null = null;
        for (const s of starts) {
          const { proc, carryAfter } = procFor(s);
          if (proc.length === 0) {
            if (carryAfter.length > 0 && carriedOnly === null) carriedOnly = carryAfter;
            continue;
          }
          const r2 = matchMany(expected, s, proc, expectedForms);
          // Do not jump past Basmala on a noisy partial match with leading wrong words
          if (s === basmalaLen && basmalaLen > 0 && r2.wrongWords.length > 0 && r2.revealed - s <= 1) {
            continue;
          }
          const newly = r2.revealed - s;
          if (newly > bestNew) {
            bestNew = newly;
            best = r2;
            bestCarry = carryAfter;
          }
        }
        if (best && bestNew > 0) {
          committed = best.revealed;
          carryRef.current = bestCarry;
          revealedRef.current = committed;
          setRevealed(committed);
          if (best.wrongWords.length) setWrongWords((w) => [...w, ...best.wrongWords]);
        } else if (carriedOnly) {
          carryRef.current = carriedOnly;
        } else if (best) {
          carryRef.current = [];
          if (best.wrongWords.length) setWrongWords((w) => [...w, ...best.wrongWords]);
        }
      }
      processedFinalWords.current = finalWords.length;
      const rawInterimWords = wordsOf(interimText);

      // If final results just arrived, or interim cleared/restarted as a new utterance,
      // lock in any progress from the previous interim utterance and anchor interimBaseRef.
      const prevInterim = prevInterimWordsRef.current;
      const isContinuation =
        rawInterimWords.length > 0 &&
        prevInterim.length > 0 &&
        rawInterimWords.length >= prevInterim.length &&
        rawInterimWords[0] === prevInterim[0];

      if (rawNew.length > 0 || !isContinuation) {
        if (lastInterimLiveRef.current > committed) {
          committed = lastInterimLiveRef.current;
          revealedRef.current = committed;
          setRevealed(committed);
        }
        interimBaseRef.current = committed;
        lastInterimLiveRef.current = committed;
      }
      prevInterimWordsRef.current = rawInterimWords;

      // Live interim matching anchored at interimBaseRef (never re-matching earlier words of the same utterance)
      const interimAnchor = interimBaseRef.current;
      const interimStarts: number[] =
        interimAnchor === 0 && basmalaLen > 0 && !looksLikeBasmalaStart(rawInterimWords)
          ? [0, basmalaLen]
          : [interimAnchor];

      let bestInterimRevealed = committed;

      for (const startPos of interimStarts) {
        let interimWords = rawInterimWords;
        const rLive = skipEmpty(expected, startPos);
        const muqLive = rLive < expected.length ? expected[rLive] : "";
        if ((MUQATTA_AT[muqLive] || MUQATTA_AT_FORMS[muqLive]) && interimWords.length > 0) {
          interimWords = collapseMuqattaat(interimWords, muqLive).words;
        }

        if (interimWords.length > 0 && startPos < tokens.length) {
          // Run strict sequential match on primary interim words
          let interimMatch = matchMany(expected, startPos, interimWords, expectedForms);
          if (
            startPos === basmalaLen &&
            basmalaLen > 0 &&
            interimMatch.wrongWords.length > 0 &&
            interimMatch.revealed - startPos <= 1
          ) {
            continue;
          }

          // Only check alternative hypotheses if primary did NOT advance at all (helps slow single-word reciters),
          // and never allow an alternative to jump more than 1 word ahead of current committed position.
          if (interimMatch.revealed <= committed && interimAlts && interimAlts.length > 0) {
            for (const altText of interimAlts) {
              let altWords = wordsOf(altText);
              if ((MUQATTA_AT[muqLive] || MUQATTA_AT_FORMS[muqLive]) && altWords.length > 0) {
                altWords = collapseMuqattaat(altWords, muqLive).words;
              }
              if (altWords.length > 0) {
                const altMatch = matchMany(expected, startPos, altWords, expectedForms);
                if (altMatch.revealed > interimMatch.revealed) {
                  const singleStepCap = skipEmpty(expected, committed + 1);
                  interimMatch = {
                    revealed: Math.min(altMatch.revealed, singleStepCap),
                    wrongWords: altMatch.wrongWords,
                  };
                  break;
                }
              }
            }
          }

          if (interimMatch.revealed > bestInterimRevealed) {
            bestInterimRevealed = interimMatch.revealed;
          }
        }
      }

      lastInterimLiveRef.current = Math.max(committed, bestInterimRevealed);
      const live = lastInterimLiveRef.current;

      setDisplayRevealed((prev) => Math.max(prev, committed, live));
      const heard = (finalText + " " + interimText).trim();
      if (heard) setLastHeard(heard);
    },
    [expected, expectedForms, basmalaLen, tokens]
  );

  const reset = useCallback(() => {
    processedFinalWords.current = 0;
    carryRef.current = [];
    revealedRef.current = 0;
    interimBaseRef.current = 0;
    lastInterimLiveRef.current = 0;
    prevInterimWordsRef.current = [];
    setRevealed(0);
    setDisplayRevealed(0);
    setWrongWords([]);
    setLastHeard("");
  }, []);

  return {
    revealed,
    displayRevealed,
    mistakes: wrongWords.length,
    wrongWords,
    lastHeard,
    handleResult,
    reset,
    setInitialProgress,
    jumpToProgress,
    completed: expected.length > 0 && displayRevealed >= expected.length,
  };
}
