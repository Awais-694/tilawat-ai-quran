"use client";

import { useEffect, useRef, useState, useCallback } from "react";

interface PdfCanvasViewerProps {
  pdfUrl: string;
  pdfBlob?: Blob | null;
  isCheckingOffline?: boolean;
  onSaveOffline?: (blob: Blob) => void;
  title: string;
  initialPage?: number;
  initialAyah?: number;
  totalAyahs?: number;
  onPageChange?: (page: number, totalPages: number) => void;
}

export function PdfCanvasViewer({
  pdfUrl,
  pdfBlob,
  isCheckingOffline = false,
  onSaveOffline,
  title,
  initialPage = 1,
  initialAyah,
  totalAyahs,
  onPageChange,
}: PdfCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState<number>(initialPage && initialPage > 0 ? initialPage : 1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [scale, setScale] = useState<number>(1.2);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const renderTaskRef = useRef<any>(null);

  // Load PDF.js library dynamically
  const ensurePdfJs = useCallback(async (): Promise<any> => {
    if (typeof window === "undefined") return null;

    const checkLib = () => {
      const lib = (window as any).pdfjsLib;
      if (lib) {
        lib.GlobalWorkerOptions.workerSrc = "/vendor/pdf/pdf.worker.min.js";
        return lib;
      }
      return null;
    };

    const existingLib = checkLib();
    if (existingLib) return existingLib;

    return new Promise((resolve, reject) => {
      // Check if script tag already in DOM
      const existing = document.querySelector('script[src*="pdf.min.js"]');
      if (existing) {
        let attempts = 0;
        const interval = setInterval(() => {
          attempts++;
          const lib = checkLib();
          if (lib) {
            clearInterval(interval);
            resolve(lib);
          } else if (attempts > 50) {
            clearInterval(interval);
            reject(new Error("PDF engine timed out"));
          }
        }, 100);

        existing.addEventListener("load", () => {
          clearInterval(interval);
          const lib = checkLib();
          if (lib) resolve(lib);
          else reject(new Error("pdfjsLib not defined after load"));
        });
        existing.addEventListener("error", () => {
          clearInterval(interval);
          reject(new Error("Failed to load PDF viewer engine"));
        });
        return;
      }

      const script = document.createElement("script");
      script.src = "/vendor/pdf/pdf.min.js";
      script.async = true;
      script.onload = () => {
        const lib = checkLib();
        if (lib) resolve(lib);
        else reject(new Error("pdfjsLib not initialized"));
      };
      script.onerror = () => reject(new Error("Failed to load PDF viewer engine"));
      document.head.appendChild(script);
    });
  }, []);

  const onSaveOfflineRef = useRef(onSaveOffline);
  onSaveOfflineRef.current = onSaveOffline;
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;
  const loadedKeyRef = useRef<string | null>(null);

  // Load PDF document
  useEffect(() => {
    if (isCheckingOffline) {
      setIsLoading(true);
      setLoadError(null);
      return;
    }

    // If already loaded for this exact URL, do not reload or blink
    if (loadedKeyRef.current === pdfUrl && pdfDoc) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setCurrentPage(1);

    async function load() {
      try {
        const lib = await ensurePdfJs();
        if (cancelled || !lib) return;

        let arrayBuffer: ArrayBuffer | null = null;

        // 1. Use cached blob only if valid and not empty (> 100 bytes)
        if (pdfBlob && pdfBlob.size > 100) {
          try {
            const buf = await pdfBlob.arrayBuffer();
            if (buf && buf.byteLength > 100) {
              arrayBuffer = buf;
            }
          } catch {
            arrayBuffer = null;
          }
        }

        // 2. Fetch fresh from server if no cached blob or if cached blob was empty
        if (!arrayBuffer) {
          const res = await fetch(pdfUrl);
          if (!res.ok) {
            throw new Error(`PDF ڈاؤنلوڈ نہیں ہو سکی (HTTP ${res.status})`);
          }
          const buf = await res.arrayBuffer();
          if (cancelled) return;

          if (!buf || buf.byteLength < 100) {
            throw new Error("پی ڈی ایف فائل خالی یا نامکمل ہے (Zero bytes)");
          }

          arrayBuffer = buf;

          // AUTO-SAVE OFFLINE: Whenever user opens any Surah online, auto-save into IndexedDB!
          if (onSaveOfflineRef.current) {
            try {
              const freshBlob = new Blob([buf], { type: "application/pdf" });
              void onSaveOfflineRef.current(freshBlob);
            } catch (autoErr) {
              console.warn("Auto-save offline error:", autoErr);
            }
          }
        }

        if (cancelled || !arrayBuffer) return;

        const loadingTask = lib.getDocument({
          data: new Uint8Array(arrayBuffer),
          cMapUrl: "/vendor/pdf/cmaps/",
          cMapPacked: true,
        });

        const doc = await loadingTask.promise;
        if (cancelled) return;

        loadedKeyRef.current = pdfUrl;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);

        let startPage = initialPage && initialPage >= 1 && initialPage <= doc.numPages ? initialPage : 1;

        // If initialAyah is provided (e.g. Tarjama search jump), try text match or proportional page
        if (initialAyah && initialAyah >= 1) {
          let foundPage: number | null = null;
          const arabicDigits = String(initialAyah).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
          const urduDigits = String(initialAyah).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
          const ayahPatterns = [
            new RegExp(`﴿\\s*(?:${initialAyah}|${arabicDigits}|${urduDigits})\\s*﴾`),
            new RegExp(`\\(\\s*(?:${initialAyah}|${arabicDigits}|${urduDigits})\\s*\\)`),
            new RegExp(`آیت\\s*(?:نمبر\\s*)?(?:${initialAyah}|${urduDigits})`),
          ];

          for (let p = 1; p <= doc.numPages; p++) {
            if (cancelled) return;
            try {
              const pageObj = await doc.getPage(p);
              const textContent = await pageObj.getTextContent();
              const pageText = textContent.items.map((item: any) => item.str || "").join(" ");
              if (pageText && ayahPatterns.some((re) => re.test(pageText))) {
                foundPage = p;
                break;
              }
            } catch {
              break;
            }
          }

          if (foundPage !== null) {
            startPage = foundPage;
          } else if (totalAyahs && totalAyahs > 0) {
            startPage = Math.max(
              1,
              Math.min(doc.numPages, Math.ceil((initialAyah / totalAyahs) * doc.numPages))
            );
          }
        }

        setCurrentPage(startPage);
        setIsLoading(false);
      } catch (err: any) {
        console.error("PDF loading error:", err);
        if (!cancelled) {
          setLoadError(err?.message || "PDF لوڈ کرنے میں خرابی آئی۔ براہ کرم دوبارہ کوشش کریں۔");
          setIsLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [pdfUrl, pdfBlob, isCheckingOffline, ensurePdfJs]);

  // Render current page onto Canvas
  const renderCurrentPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current) return;

    try {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }

      setIsRendering(true);
      const page = await pdfDoc.getPage(currentPage);
      const canvas = canvasRef.current;
      if (!canvas) return;

      const container = containerRef.current;
      const containerWidth = container ? container.clientWidth - 16 : 600;

      // Calculate responsive fit
      const unscaledViewport = page.getViewport({ scale: 1 });
      const fitScale = Math.min(2.5, Math.max(0.8, (containerWidth / unscaledViewport.width) * scale));
      const viewport = page.getViewport({ scale: fitScale });

      // Handle HiDPI displays (retina screens on mobile)
      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = Math.floor(viewport.width) + "px";
      canvas.style.height = Math.floor(viewport.height) + "px";

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.scale(outputScale, outputScale);

      const renderContext = {
        canvasContext: ctx,
        viewport: viewport,
      };

      const task = page.render(renderContext);
      renderTaskRef.current = task;
      await task.promise;
      ctx.restore();
      setIsRendering(false);
    } catch (err: any) {
      if (err?.name !== "RenderingCancelledException") {
        console.error("Page render error:", err);
      }
      setIsRendering(false);
    }
  }, [pdfDoc, currentPage, scale]);

  useEffect(() => {
    void renderCurrentPage();
  }, [renderCurrentPage]);

  // Notify parent on page changes
  useEffect(() => {
    if (pdfDoc && totalPages > 0) {
      onPageChangeRef.current?.(currentPage, totalPages);
    }
  }, [currentPage, totalPages, pdfDoc]);

  // Window resize handler to maintain sharp responsive canvas
  useEffect(() => {
    let timer: any;
    const handleResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void renderCurrentPage();
      }, 200);
    };
    window.addEventListener("resize", handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
    };
  }, [renderCurrentPage]);

  const handleNextPage = useCallback(() => {
    setCurrentPage((p) => {
      if (p < totalPages) {
        window.scrollTo({ top: 120, behavior: "smooth" });
        return p + 1;
      }
      return p;
    });
  }, [totalPages]);

  const handlePrevPage = useCallback(() => {
    setCurrentPage((p) => {
      if (p > 1) {
        window.scrollTo({ top: 120, behavior: "smooth" });
        return p - 1;
      }
      return p;
    });
  }, []);

  // Touch swipe support for mobile RTL Mushaf reading (swipe right = Next, swipe left = Prev)
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now(),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;

    // If zoomed in horizontally, let the user pan instead of flipping pages
    const vp = viewportRef.current;
    if (vp && vp.scrollWidth > vp.clientWidth + 8) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const dt = Date.now() - start.time;

    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 650) {
      if (dx > 0) {
        handleNextPage();
      } else {
        handlePrevPage();
      }
    }
  };

  return (
    <div className="w-full flex flex-col items-center select-none" ref={containerRef}>
      {/* Top Floating Controls Bar */}
      <div className="w-full bg-[#fbf9f4] border border-[#ded5c0] rounded-2xl px-3 py-2 mb-2.5 flex items-center justify-between gap-2 shadow-xs flex-wrap">
        {/* Page status */}
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#112a1d]">
          <span className="w-2 h-2 rounded-full bg-emerald-600" />
          <span>
            صفحہ {currentPage} از {totalPages}
          </span>
          <span className="text-[11px] text-[#527060] font-normal hidden sm:inline">
            (Page {currentPage} of {totalPages})
          </span>
        </div>

        {/* Zoom Stepper */}
        <div className="flex items-center gap-1 bg-white border border-[#ded5c0] rounded-xl p-0.5 shadow-2xs">
          <button
            onClick={() => setScale((s) => Math.max(0.8, s - 0.2))}
            disabled={scale <= 0.8}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[#efe8d6] disabled:opacity-30 text-[#112a1d] font-bold text-xs active:scale-95 transition-all cursor-pointer"
            title="Zoom Out"
          >
            A−
          </button>
          <span className="text-[11px] font-mono font-bold text-emerald-950 px-1 min-w-[36px] text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale((s) => Math.min(2.0, s + 0.2))}
            disabled={scale >= 2.0}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[#efe8d6] disabled:opacity-30 text-[#112a1d] font-bold text-xs active:scale-95 transition-all cursor-pointer"
            title="Zoom In"
          >
            A+
          </button>
        </div>

        {/* Page Switch Buttons (RTL: Next on left, Prev on right) */}
        <div className="flex items-center gap-1">
          <button
            onClick={handleNextPage}
            disabled={currentPage >= totalPages}
            className="px-2.5 py-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-30 text-white text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
            title="Next Page"
          >
            ← Next
          </button>
          <button
            onClick={handlePrevPage}
            disabled={currentPage <= 1}
            className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#efe8d6] disabled:opacity-30 border border-[#ded5c0] text-xs font-bold text-[#112a1d] shadow-2xs active:scale-95 transition-all cursor-pointer"
            title="Previous Page"
          >
            Prev →
          </button>
        </div>
      </div>

      {/* Main Canvas Viewport Frame */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="w-full flex flex-col items-center justify-center min-h-[400px] sm:min-h-[600px] bg-[#fcfaf5] rounded-2xl border border-[#d9ccb0] p-1.5 sm:p-3 shadow-md relative overflow-x-auto touch-pan-y"
      >
        {/* Loading Spinner State */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
            <div className="w-10 h-10 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <div className="text-sm font-bold text-[#112a1d]">
              پی ڈی ایف لوڈ ہو رہی ہے...
            </div>
            <p className="text-xs text-[#527060]">
              اصل 16 سطری مصحف اسکرین پر تیار کیا جا رہا ہے
            </p>
          </div>
        )}

        {/* Error Fallback */}
        {loadError && (
          <div className="flex flex-col items-center justify-center py-16 text-center max-w-md px-4 gap-3">
            <div className="text-3xl">⚠️</div>
            <div className="text-sm font-bold text-rose-800">{loadError}</div>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold text-xs shadow-md active:scale-95 transition-all"
            >
              براہِ راست نئے ٹیب میں کھولیں (Open in New Tab)
            </a>
          </div>
        )}

        {/* The Native HTML5 Canvas: Crisp rendering on all mobile & desktop browsers! */}
        <canvas
          ref={canvasRef}
          className={`shadow-lg rounded-xl max-w-full transition-opacity duration-200 bg-white ${
            isLoading || loadError ? "hidden" : "block"
          }`}
          style={{
            boxShadow: "0 8px 30px rgba(0, 0, 0, 0.12)",
          }}
        />

        {isRendering && !isLoading && (
          <div className="absolute top-4 right-4 bg-black/60 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-xs">
            Rendering…
          </div>
        )}
      </div>
    </div>
  );
}
