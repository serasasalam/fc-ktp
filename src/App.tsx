import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Printer,
  RotateCcw,
  ScanLine,
  SlidersHorizontal,
} from "lucide-react";
import type {
  BackSourceMode,
  CropState,
  DuplexCalibration,
  FilterSettings,
  KtpImageAsset,
  PrintMode,
} from "./types";
import {
  FULL_CARD_CROP,
  autoCropForPermanentBackStorage,
  autoDetectKtpCanvas,
  detectKtpWithGeminiAI,
  generateDefaultEktpBackDataUrl,
  generateSampleFlatbedScan,
  loadImageElement,
  readFileAsDataUrl,
  renderProcessedKtp,
} from "./utils/ktpImageProcessor";
import { getMaxQuantityForMode } from "./utils/printLayout";
import { KtpUploadBox } from "./components/KtpUploadBox";
import { BackSideSourcePanel } from "./components/BackSideSourcePanel";
import { ManualCropModal } from "./components/ManualCropModal";
import { A4PreviewSheet, PrintOnlyA4Sheet } from "./components/A4PreviewSheet";
import { StepSettingsPanel } from "./components/StepSettingsPanel";
import { DuplexFlipGuide, PrinterScaleReminder } from "./components/DuplexFlipGuide";
import { OfflineIndicator, PWAInstallButton } from "./components/PWAInstallButton";
import { ScannerHeaderControl } from "./components/ScannerHeaderControl";
import { useScannerBridge } from "./hooks/useScannerBridge";
import { downloadWindowsScannerBridgeBat } from "./utils/scannerBridgeScript";

const CALIBRATION_STORAGE_KEY = "cetak_ktp_cepat_calibration_v1";
const SAVED_EKTP_BACK_STORAGE_KEY = "cetak_ktp_cepat_saved_ektp_back_v1";

const DEFAULT_FILTERS: FilterSettings = {
  mode: "bw",
  brightness: 0,
  contrast: 0,
};

function loadSavedCalibration(): DuplexCalibration {
  try {
    const raw = localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return { offsetX: 0, offsetY: 0 };
    const parsed = JSON.parse(raw) as Partial<DuplexCalibration>;
    const clamp = (v: unknown) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return 0;
      return Math.max(-5, Math.min(5, Math.round(n * 2) / 2));
    };
    return {
      offsetX: clamp(parsed.offsetX),
      offsetY: clamp(parsed.offsetY),
    };
  } catch {
    return { offsetX: 0, offsetY: 0 };
  }
}

function loadSavedEktpBack(): string | null {
  try {
    const saved = localStorage.getItem(SAVED_EKTP_BACK_STORAGE_KEY);
    if (saved && saved.startsWith("data:image/")) {
      return saved;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Aset gambar sisi depan & upload manual sisi belakang milik pelanggan saat ini
  const [frontAsset, setFrontAsset] = useState<KtpImageAsset | null>(null);
  const [backAsset, setBackAsset] = useState<KtpImageAsset | null>(null);

  // Sumber Sisi Belakang: Opsi 1 (Default e-KTP Bawaan/Tersimpan) vs Opsi 2 (Upload Manual)
  const [backSourceMode, setBackSourceMode] = useState<BackSourceMode>("default-ektp");
  const [builtInEktpBackRaw] = useState<string>(() => generateDefaultEktpBackDataUrl());
  const [savedEktpBackRaw, setSavedEktpBackRaw] = useState<string | null>(loadSavedEktpBack);
  const [defaultBackProcessedUrl, setDefaultBackProcessedUrl] = useState<string>(
    () => loadSavedEktpBack() || generateDefaultEktpBackDataUrl()
  );
  const [savingPermanentBack, setSavingPermanentBack] = useState(false);
  const [permanentBackMessage, setPermanentBackMessage] = useState<string | null>(null);
  const [permanentBackError, setPermanentBackError] = useState<string | null>(null);

  // Status loading & error terpisah untuk depan/belakang manual
  const [frontProcessing, setFrontProcessing] = useState(false);
  const [backProcessing, setBackProcessing] = useState(false);
  const [frontAiLoading, setFrontAiLoading] = useState(false);
  const [backAiLoading, setBackAiLoading] = useState(false);
  const [frontError, setFrontError] = useState<string | null>(null);
  const [backError, setBackError] = useState<string | null>(null);

  // Jembatan Scanner Lokal Windows (localhost:5055)
  const scannerBridge = useScannerBridge();
  const [isScanningFront, setIsScanningFront] = useState(false);
  const [isScanningBack, setIsScanningBack] = useState(false);
  const [scanFrontError, setScanFrontError] = useState<string | null>(null);
  const [scanBackError, setScanBackError] = useState<string | null>(null);

  // Modal crop manual
  const [cropModalSide, setCropModalSide] = useState<"front" | "back" | null>(null);

  // Pengaturan cetak (Langkah 2)
  const [printMode, setPrintMode] = useState<PrintMode>("duplex");
  const [quantity, setQuantity] = useState<number>(2);
  const [filters, setFilters] = useState<FilterSettings>(DEFAULT_FILTERS);
  const [showCutLines, setShowCutLines] = useState<boolean>(true);

  // Langkah 3: pratinjau halaman, kalibrasi, & target cetak
  const [previewPage, setPreviewPage] = useState<1 | 2>(1);
  const [printTargetPage, setPrintTargetPage] = useState<1 | 2>(1);
  const [frontPrinted, setFrontPrinted] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [calibration, setCalibration] = useState<DuplexCalibration>(loadSavedCalibration);

  // Simpan kalibrasi otomatis ke localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(calibration));
    } catch {
      // Abaikan jika storage penuh/diblokir
    }
  }, [calibration]);

  // Helper memproses gambar baru (upload / drop / paste / contoh)
  const ingestImageDataUrl = useCallback(
    async (side: "front" | "back", dataUrl: string) => {
      const setProc = side === "front" ? setFrontProcessing : setBackProcessing;
      const setErr = side === "front" ? setFrontError : setBackError;
      const setAsset = side === "front" ? setFrontAsset : setBackAsset;

      setProc(true);
      setErr(null);
      try {
        const img = await loadImageElement(dataUrl);
        const detected = autoDetectKtpCanvas(img);
        const processedUrl = await renderProcessedKtp(dataUrl, detected.crop, filters);

        setAsset({
          originalUrl: dataUrl,
          originalWidth: img.naturalWidth,
          originalHeight: img.naturalHeight,
          crop: detected.crop,
          processedUrl,
          detectSource: "canvas",
          detectNote: detected.note,
        });
      } catch (err: unknown) {
        setErr(
          err instanceof Error
            ? err.message
            : "Gagal memproses gambar. Pastikan file berupa JPG atau PNG."
        );
      } finally {
        setProc(false);
      }
    },
    [filters]
  );

  const handleFileSelect = useCallback(
    async (side: "front" | "back", file: File) => {
      const setErr = side === "front" ? setFrontError : setBackError;
      try {
        const dataUrl = await readFileAsDataUrl(file);
        await ingestImageDataUrl(side, dataUrl);
      } catch (err: unknown) {
        setErr(err instanceof Error ? err.message : "Gagal membaca file gambar.");
      }
    },
    [ingestImageDataUrl]
  );

  // Scan langsung dari jembatan scanner lokal Windows -> otomatis masuk Auto-Detect & Auto-Crop
  const handleDirectScan = useCallback(
    async (side: "front" | "back") => {
      if (isScanningFront || isScanningBack) return;

      const setScanning = side === "front" ? setIsScanningFront : setIsScanningBack;
      const setScanErr = side === "front" ? setScanFrontError : setScanBackError;
      const setAssetErr = side === "front" ? setFrontError : setBackError;

      setScanning(true);
      setScanErr(null);
      setAssetErr(null);
      try {
        const scannedFile = await scannerBridge.scanFromPrinter(
          side === "front" ? "depan" : "belakang"
        );
        await handleFileSelect(side, scannedFile);
      } catch (err: unknown) {
        setScanErr(
          err instanceof Error
            ? err.message
            : "Gagal memindai dari printer. Pastikan printer menyala dan JALANKAN-SCANNER.bat sudah dibuka."
        );
      } finally {
        setScanning(false);
      }
    },
    [isScanningFront, isScanningBack, scannerBridge, handleFileSelect]
  );

  // Global Ctrl+V Paste listener untuk kenyamanan operator kasir fotocopy
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      // Jangan bajak paste jika sedang fokus di modal crop atau input teks
      if (cropModalSide) return;
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (!blob) continue;
          e.preventDefault();

          // Tentukan sisi target berdasarkan langkah dan mode sumber belakang yang aktif
          const targetSide: "front" | "back" =
            step === 2 && printMode !== "single" && backSourceMode === "manual-upload"
              ? "back"
              : "front";
          handleFileSelect(targetSide, blob);
          break;
        }
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [step, printMode, backSourceMode, cropModalSide, handleFileSelect]);

  // Render ulang 300 DPI secara halus saat slider filter atau sumber belakang bawaan/tersimpan berubah
  const activeDefaultBackRaw = savedEktpBackRaw ?? builtInEktpBackRaw;
  const filterRenderTimeout = useRef<number | null>(null);
  useEffect(() => {
    if (filterRenderTimeout.current) {
      window.clearTimeout(filterRenderTimeout.current);
    }

    filterRenderTimeout.current = window.setTimeout(async () => {
      if (frontAsset) {
        const nextUrl = await renderProcessedKtp(
          frontAsset.originalUrl,
          frontAsset.crop,
          filters
        );
        setFrontAsset((prev) =>
          prev && prev.originalUrl === frontAsset.originalUrl
            ? { ...prev, processedUrl: nextUrl }
            : prev
        );
      }
      if (backAsset) {
        const nextUrl = await renderProcessedKtp(
          backAsset.originalUrl,
          backAsset.crop,
          filters
        );
        setBackAsset((prev) =>
          prev && prev.originalUrl === backAsset.originalUrl
            ? { ...prev, processedUrl: nextUrl }
            : prev
        );
      }
      if (activeDefaultBackRaw) {
        const nextDefaultBack = await renderProcessedKtp(
          activeDefaultBackRaw,
          FULL_CARD_CROP,
          filters
        );
        setDefaultBackProcessedUrl(nextDefaultBack);
      }
    }, 90);

    return () => {
      if (filterRenderTimeout.current) {
        window.clearTimeout(filterRenderTimeout.current);
      }
    };
    // Sengaja hanya bergantung pada perubahan filter & sumber belakang e-KTP aktif
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, activeDefaultBackRaw]);

  // Simpan Permanen Scan Belakang e-KTP Asli ke localStorage (auto-crop 85.6:54)
  const handleUploadPermanentEktpBack = async (file: File) => {
    setSavingPermanentBack(true);
    setPermanentBackError(null);
    setPermanentBackMessage(null);
    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      const { croppedUrl } = await autoCropForPermanentBackStorage(rawDataUrl);
      try {
        localStorage.setItem(SAVED_EKTP_BACK_STORAGE_KEY, croppedUrl);
      } catch {
        throw new Error(
          "Penyimpanan browser penuh. Coba unggah file gambar yang lebih kecil."
        );
      }
      setSavedEktpBackRaw(croppedUrl);
      setPermanentBackMessage(
        "Scan belakang e-KTP asli berhasil di-crop 85,6 × 54 mm dan disimpan permanen."
      );
    } catch (err: unknown) {
      setPermanentBackError(
        err instanceof Error
          ? err.message
          : "Gagal memproses scan belakang e-KTP."
      );
    } finally {
      setSavingPermanentBack(false);
    }
  };

  const handleRestoreBuiltInEktpBack = () => {
    try {
      localStorage.removeItem(SAVED_EKTP_BACK_STORAGE_KEY);
    } catch {
      // Abaikan jika storage tidak tersedia
    }
    setSavedEktpBackRaw(null);
    setPermanentBackError(null);
    setPermanentBackMessage("Dikembalikan ke pola belakang e-KTP bawaan.");
  };

  // Deteksi Cerdas AI (Gemini Vision bounding box)
  const handleRunAiDetect = async (side: "front" | "back") => {
    const asset = side === "front" ? frontAsset : backAsset;
    if (!asset) return;

    const setAiLoading = side === "front" ? setFrontAiLoading : setBackAiLoading;
    const setErr = side === "front" ? setFrontError : setBackError;
    const setAsset = side === "front" ? setFrontAsset : setBackAsset;

    setAiLoading(true);
    setErr(null);
    try {
      const img = await loadImageElement(asset.originalUrl);
      const detected = await detectKtpWithGeminiAI(img);
      const processedUrl = await renderProcessedKtp(
        asset.originalUrl,
        detected.crop,
        filters
      );
      setAsset((prev) =>
        prev
          ? {
              ...prev,
              crop: detected.crop,
              processedUrl,
              detectSource: "ai",
              detectNote: detected.note,
            }
          : prev
      );
    } catch (err: unknown) {
      setErr(
        err instanceof Error
          ? err.message
          : "Deteksi Cerdas AI gagal. Gunakan Crop Manual untuk menyesuaikan tepi kartu."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveManualCrop = async (
    nextCrop: CropState,
    source: "manual" | "canvas" | "ai",
    note: string
  ) => {
    const side = cropModalSide;
    if (!side) return;
    const asset = side === "front" ? frontAsset : backAsset;
    const setAsset = side === "front" ? setFrontAsset : setBackAsset;
    setCropModalSide(null);
    if (!asset) return;

    const processedUrl = await renderProcessedKtp(
      asset.originalUrl,
      nextCrop,
      filters
    );
    setAsset((prev) =>
      prev
        ? {
            ...prev,
            crop: nextCrop,
            processedUrl,
            detectSource: source,
            detectNote: note,
          }
        : prev
    );
  };

  const handleChangePrintMode = (mode: PrintMode) => {
    setPrintMode(mode);
    const maxAllowed = getMaxQuantityForMode(mode);
    if (quantity > maxAllowed) {
      setQuantity(maxAllowed);
    }
    if (mode !== "duplex") {
      setPreviewPage(1);
    }
    setFrontPrinted(false);
  };

  const handleTriggerPrint = (pageToPrint: 1 | 2) => {
    setPrintTargetPage(pageToPrint);
    setPreviewPage(pageToPrint);
    if (pageToPrint === 1 && printMode === "duplex") {
      setFrontPrinted(true);
    }
    // Pastikan DOM PrintOnlyA4Sheet sudah ter-commit sebelum memanggil window.print()
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const handleResetAll = () => {
    // Hanya menghapus scan milik pelanggan saat ini (depan & upload manual belakang).
    // TIDAK menghapus scan belakang e-KTP permanen maupun kalibrasi printer di localStorage.
    setStep(1);
    setFrontAsset(null);
    setBackAsset(null);
    setBackSourceMode("default-ektp");
    setFrontError(null);
    setBackError(null);
    setScanFrontError(null);
    setScanBackError(null);
    setPermanentBackMessage(null);
    setPermanentBackError(null);
    setFilters(DEFAULT_FILTERS);
    setPreviewPage(1);
    setPrintTargetPage(1);
    setFrontPrinted(false);
  };

  const needsBackSide = printMode === "duplex" || printMode === "side-by-side";
  const effectiveBackUrl =
    backSourceMode === "default-ektp"
      ? defaultBackProcessedUrl
      : backAsset?.processedUrl ?? null;

  const canProceedToStep2 =
    Boolean(frontAsset) && !frontProcessing && !isScanningFront;
  const canProceedToStep3 =
    Boolean(frontAsset) &&
    (!needsBackSide || Boolean(effectiveBackUrl)) &&
    !backProcessing &&
    !isScanningBack &&
    !savingPermanentBack;

  const activeModalAsset =
    cropModalSide === "front"
      ? frontAsset
      : cropModalSide === "back"
      ? backAsset
      : null;

  return (
    <>
      {/* =================================================================
          APLIKASI LAYAR (Disembunyikan total saat mencetak lewat .no-print)
          ================================================================= */}
      <div className="no-print min-h-screen flex flex-col bg-[#F6F7F9] text-slate-900">
        {/* Top Bar 3 Zona Bersih + Indikator Status Scanner Lokal */}
        <header className="md:sticky md:top-0 z-30 border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8 h-16">
            {/* Zona 1: Wordmark Tunggal */}
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cetak KTP Cepat
            </button>

            {/* Zona 2: Navigasi Langkah Berurutan */}
            <nav
              aria-label="Langkah cetak KTP"
              className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100 p-1"
            >
              {[
                { num: 1 as const, label: "1. Sisi Depan", enabled: true },
                {
                  num: 2 as const,
                  label: "2. Pengaturan & Belakang",
                  enabled: canProceedToStep2,
                },
                {
                  num: 3 as const,
                  label: "3. Pratinjau & Cetak",
                  enabled: canProceedToStep3,
                },
              ].map((item) => {
                const isActive = step === item.num;
                const isDone =
                  (item.num === 1 && Boolean(frontAsset)) ||
                  (item.num === 2 && canProceedToStep3 && step === 3);

                return (
                  <button
                    key={item.num}
                    type="button"
                    disabled={!item.enabled}
                    onClick={() => item.enabled && setStep(item.num)}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? "bg-white text-blue-700 shadow-xs"
                        : item.enabled
                        ? "text-slate-600 hover:text-slate-900 cursor-pointer"
                        : "text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    {isDone && !isActive && (
                      <Check className="h-4 w-4 text-emerald-600" />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Zona 3: Aksi Install PC & Reset */}
            <div className="flex items-center gap-2.5 shrink-0">
              <PWAInstallButton />
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                <span className="hidden sm:inline">Reset / Scan Baru</span>
                <span className="sm:hidden">Reset</span>
              </button>
            </div>
          </div>

          {/* Stepper Mobile Ringkas */}
          <div className="flex md:hidden border-t border-slate-200 bg-slate-50 px-4 py-2 gap-2">
            {[
              { num: 1 as const, label: "1. Depan", enabled: true },
              { num: 2 as const, label: "2. Atur", enabled: canProceedToStep2 },
              { num: 3 as const, label: "3. Cetak", enabled: canProceedToStep3 },
            ].map((item) => (
              <button
                key={item.num}
                type="button"
                disabled={!item.enabled}
                onClick={() => item.enabled && setStep(item.num)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-bold whitespace-nowrap ${
                  step === item.num
                    ? "bg-blue-700 text-white"
                    : item.enabled
                    ? "bg-white text-slate-700 border border-slate-200"
                    : "text-slate-400"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {/* Baris Status Jembatan Scanner Lokal Windows */}
          <ScannerHeaderControl
            status={scannerBridge.status}
            scannerName={scannerBridge.scannerName}
            settings={scannerBridge.settings}
            onRefreshStatus={() => scannerBridge.checkStatus()}
            onSaveSettings={scannerBridge.updateSettings}
          />
        </header>

        {/* Konten Utama Workbench */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {/* ==========================================================
              LANGKAH 1: INPUT SISI DEPAN KTP
              ========================================================== */}
          {step === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Kolom Kiri: Area Upload Besar Sisi Depan */}
              <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                <div className="mb-6">
                  <p className="text-xs font-semibold text-blue-700">
                    Langkah 1 dari 3
                  </p>
                  <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                    Masukkan Sisi Depan KTP
                  </h1>
                  <p className="mt-1.5 text-sm sm:text-base text-slate-600">
                    Unggah hasil scan A4 penuh atau foto KTP. Sistem langsung mendeteksi kotak kartu, meluruskan orientasi, dan memotong ke rasio asli{" "}
                    <span className="font-mono-num font-semibold text-slate-800">
                      85,6 × 54 mm
                    </span>
                    .
                  </p>
                </div>

                {/* Tombol Utama Scan Langsung dari Printer (Jembatan Scanner Lokal) */}
                <div className="mb-5 space-y-3">
                  <button
                    type="button"
                    disabled={isScanningFront || frontProcessing}
                    onClick={() => handleDirectScan("front")}
                    className={`w-full inline-flex items-center justify-center gap-3 rounded-xl px-6 py-4 text-base sm:text-lg font-extrabold text-white transition-colors shadow-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-80 ${
                      scannerBridge.status === "connected"
                        ? "bg-emerald-700 hover:bg-emerald-800"
                        : "bg-blue-700 hover:bg-blue-800"
                    }`}
                  >
                    {isScanningFront ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin shrink-0" />
                        <span>
                          Sedang memindai dari printer... Mohon tunggu 5–15 detik.
                        </span>
                      </>
                    ) : (
                      <>
                        <ScanLine className="h-6 w-6 shrink-0" />
                        <span>
                          Scan KTP Sekarang
                          {scannerBridge.status === "connected" &&
                          scannerBridge.scannerName
                            ? ` (${scannerBridge.scannerName})`
                            : ` (${scannerBridge.settings.dpi} DPI)`}
                        </span>
                      </>
                    )}
                  </button>

                  {scanFrontError && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 leading-relaxed">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                      <div className="space-y-2">
                        <p className="font-bold">
                          {scannerBridge.status === "connected"
                            ? "Gagal Memindai dari Scanner"
                            : "Scanner Lokal Tidak Terhubung"}
                        </p>
                        <p className="text-xs text-amber-900">
                          {scanFrontError}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            let portNum = 5055;
                            try {
                              const u = new URL(scannerBridge.settings.bridgeUrl);
                              if (u.port) portNum = parseInt(u.port, 10) || 5055;
                            } catch {
                              // default 5055
                            }
                            downloadWindowsScannerBridgeBat(portNum);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download JALANKAN-SCANNER.bat (Perbaikan Canon G2730)
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-3 pt-1">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-xs font-medium text-slate-400">
                      atau pilih file / seret / paste Ctrl+V di bawah
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>
                </div>

                <KtpUploadBox
                  sideLabel="Sisi Depan KTP"
                  asset={frontAsset}
                  isProcessing={frontProcessing || isScanningFront}
                  isAiDetecting={frontAiLoading}
                  errorMessage={frontError}
                  onSelectFile={(file) => handleFileSelect("front", file)}
                  onOpenManualCrop={() => setCropModalSide("front")}
                  onRunAiDetect={() => handleRunAiDetect("front")}
                  onLoadSample={() =>
                    ingestImageDataUrl("front", generateSampleFlatbedScan("front"))
                  }
                />

                {/* Footer Aksi Langkah 1 */}
                <div className="mt-7 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs text-slate-500">
                    Tip cepat: Habis scan di software Canon/Windows? Copy gambar lalu langsung tekan{" "}
                    <span className="font-mono-num font-semibold text-slate-700">
                      Ctrl+V
                    </span>{" "}
                    di halaman ini.
                  </p>
                  <button
                    type="button"
                    disabled={!canProceedToStep2}
                    onClick={() => setStep(2)}
                    className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-700 px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    Lanjut ke Pengaturan Cetak
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Kolom Kanan: Ringkasan Standar Presisi & Cara Kerja Cepat */}
              <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Alur Cepat 3 Langkah
                  </h2>
                  <ol className="mt-4 space-y-4 text-sm text-slate-600">
                    <li className="flex gap-3">
                      <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-700 text-xs font-bold text-white">
                        1
                      </span>
                      <div>
                        <p className="font-bold text-slate-900">Scan / Paste KTP Depan</p>
                        <p className="mt-0.5 text-xs leading-relaxed">
                          Otomatis memotong area putih kertas A4 dan memutar 90° jika posisi KTP berdiri.
                        </p>
                      </div>
                    </li>
                    <li className="flex gap-3">
                      <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200 text-xs font-bold text-slate-700">
                        2
                      </span>
                      <div>
                        <p className="font-bold text-slate-900">Pilih Mode &amp; Jumlah</p>
                        <p className="mt-0.5 text-xs leading-relaxed">
                          Pilih 1 Sisi, Bolak-Balik 2 Muka, atau Berdampingan, lalu atur filter Hitam-Putih Fotocopy.
                        </p>
                      </div>
                    </li>
                    <li className="flex gap-3">
                      <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200 text-xs font-bold text-slate-700">
                        3
                      </span>
                      <div>
                        <p className="font-bold text-slate-900">Cetak Presisi di A4</p>
                        <p className="mt-0.5 text-xs leading-relaxed">
                          Langsung cetak Halaman Depan lalu Halaman Belakang yang otomatis ter-mirror untuk Canon G2730.
                        </p>
                      </div>
                    </li>
                  </ol>
                </div>

                <div className="border-t border-slate-200 pt-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    Spesifikasi Presisi Kertas A4
                  </h3>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <dt className="text-slate-500">Ukuran e-KTP Asli</dt>
                      <dd className="font-mono-num font-semibold text-slate-900">
                        85,6 × 54,0 mm
                      </dd>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <dt className="text-slate-500">Kertas &amp; Grid</dt>
                      <dd className="font-mono-num font-semibold text-slate-900">
                        A4 · 2 Kolom × 5 Baris
                      </dd>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <dt className="text-slate-500">Margin Kiri / Kanan</dt>
                      <dd className="font-mono-num font-semibold text-slate-900">
                        15,4 mm / 15,4 mm
                      </dd>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <dt className="text-slate-500">Margin Atas / Bawah</dt>
                      <dd className="font-mono-num font-semibold text-slate-900">
                        9,5 mm / 9,5 mm
                      </dd>
                    </div>
                    <div className="flex justify-between py-1">
                      <dt className="text-slate-500">Jarak Kolom / Baris</dt>
                      <dd className="font-mono-num font-semibold text-slate-900">
                        8,0 mm / 2,0 mm
                      </dd>
                    </div>
                  </dl>
                </div>
              </aside>
            </div>
          )}

          {/* ==========================================================
              LANGKAH 2: PENGATURAN CETAK & SISI BELAKANG
              ========================================================== */}
          {step === 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Kolom Kiri: Pengaturan Mode, Jumlah, Filter, Garis Potong */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                <div className="mb-6">
                  <p className="text-xs font-semibold text-blue-700">
                    Langkah 2 dari 3
                  </p>
                  <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                    Pengaturan Cetak &amp; Kualitas
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Pilih jenis cetak, tentukan jumlah potongan, dan sesuaikan kecerahan agar teks KTP tercetak jelas.
                  </p>
                </div>

                <StepSettingsPanel
                  printMode={printMode}
                  quantity={quantity}
                  filters={filters}
                  showCutLines={showCutLines}
                  onChangeMode={handleChangePrintMode}
                  onChangeQuantity={setQuantity}
                  onChangeFilters={setFilters}
                  onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                  onToggleCutLines={setShowCutLines}
                />

                {/* Navigasi Bawah Langkah 2 */}
                <div className="mt-7 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Kembali ke Sisi Depan
                  </button>

                  <button
                    type="button"
                    disabled={!canProceedToStep3}
                    onClick={() => {
                      setPreviewPage(1);
                      setStep(3);
                    }}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-blue-700 px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    Lanjut ke Pratinjau &amp; Cetak
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Kolom Kanan: Upload Sisi Belakang (jika diperlukan) + Pratinjau Filter Langsung */}
              <div className="lg:col-span-5 space-y-6">
                {needsBackSide && (
                  <BackSideSourcePanel
                    printMode={printMode}
                    backSourceMode={backSourceMode}
                    onChangeBackSourceMode={setBackSourceMode}
                    defaultBackPreviewUrl={defaultBackProcessedUrl}
                    hasCustomPermanentBack={Boolean(savedEktpBackRaw)}
                    isSavingPermanentBack={savingPermanentBack}
                    permanentBackMessage={permanentBackMessage}
                    permanentBackError={permanentBackError}
                    onUploadPermanentBack={handleUploadPermanentEktpBack}
                    onRestoreBuiltInBack={handleRestoreBuiltInEktpBack}
                    manualBackAsset={backAsset}
                    manualBackProcessing={backProcessing}
                    manualBackAiLoading={backAiLoading}
                    manualBackError={backError}
                    onSelectManualBackFile={(file) => handleFileSelect("back", file)}
                    onOpenManualBackCrop={() => setCropModalSide("back")}
                    onRunManualBackAiDetect={() => handleRunAiDetect("back")}
                    onLoadSampleBack={() =>
                      ingestImageDataUrl("back", generateSampleFlatbedScan("back"))
                    }
                    scannerConnected={scannerBridge.status === "connected"}
                    scannerDpi={scannerBridge.settings.dpi}
                    isScanningBack={isScanningBack}
                    scanBackError={scanBackError}
                    onScanBackFromPrinter={() => handleDirectScan("back")}
                  />
                )}

                {/* Pratinjau Efek Filter pada Sisi Depan */}
                {frontAsset && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-sm font-bold text-slate-900">
                        Pratinjau Hasil Filter — Sisi Depan
                      </h2>
                      <span className="text-xs font-medium text-slate-500">
                        {filters.mode === "bw" ? "Hitam-Putih Tajam" : "Warna Asli"}
                      </span>
                    </div>
                    <div
                      className="w-full overflow-hidden rounded-lg border border-slate-300 bg-white"
                      style={{ aspectRatio: "85.6 / 54" }}
                    >
                      <img
                        src={frontAsset.processedUrl}
                        alt="Pratinjau filter sisi depan KTP"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-fill"
                      />
                    </div>
                    <p className="mt-2.5 text-xs text-slate-500">
                      Perubahan mode warna, kecerahan, dan kontras langsung diterapkan ke hasil cetak 300 DPI.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==========================================================
              LANGKAH 3: PRATINJAU A4 & CETAK (MANUAL DUPLEX CANON G2730)
              ========================================================== */}
          {step === 3 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Kolom Kiri: Pratinjau Kertas A4 Real-Time */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                  <div>
                    <p className="text-xs font-semibold text-blue-700">
                      Langkah 3 dari 3
                    </p>
                    <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900">
                      Pratinjau Kertas A4
                    </h1>
                  </div>

                  {/* Tab Halaman 1 / Halaman 2 khusus mode Bolak-Balik */}
                  {printMode === "duplex" ? (
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setPreviewPage(1)}
                        className={`rounded-lg px-4 py-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          previewPage === 1
                            ? "bg-white text-blue-700 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Halaman 1: Depan
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewPage(2)}
                        className={`rounded-lg px-4 py-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          previewPage === 2
                            ? "bg-white text-blue-700 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Halaman 2: Belakang
                      </button>
                    </div>
                  ) : (
                    <span className="font-mono-num text-xs font-semibold text-slate-500">
                      A4 · 210 × 297 mm
                    </span>
                  )}
                </div>

                {/* Kanvas Pratinjau A4 */}
                <div className="rounded-xl bg-slate-100/90 border border-slate-200 p-4 sm:p-6">
                  <A4PreviewSheet
                    mode={printMode}
                    quantity={quantity}
                    page={printMode === "duplex" ? previewPage : 1}
                    frontUrl={frontAsset?.processedUrl ?? null}
                    backUrl={effectiveBackUrl}
                    showCutLines={showCutLines}
                    calibration={calibration}
                  />
                </div>

                {/* Info Ringkas Layout & Mirroring */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    {printMode === "duplex" && previewPage === 2
                      ? `Halaman Belakang otomatis di-mirror horizontal (Offset X: ${
                          calibration.offsetX >= 0 ? `+${calibration.offsetX}` : calibration.offsetX
                        } mm, Y: ${
                          calibration.offsetY >= 0 ? `+${calibration.offsetY}` : calibration.offsetY
                        } mm).`
                      : `Ukuran kartu tepat 85,6 × 54,0 mm · Margin simetris 15,4 mm (kiri/kanan) & 9,5 mm (atas/bawah).`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Ubah Pengaturan
                  </button>
                </div>
              </div>

              {/* Kolom Kanan: Pusat Kontrol Cetak & Kalibrasi Canon G2730 */}
              <div className="lg:col-span-5 space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Siap Dicetak ke Printer A4
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Mode:{" "}
                      <strong className="text-slate-900">
                        {printMode === "single"
                          ? "1 Sisi (Depan Saja)"
                          : printMode === "duplex"
                          ? "Bolak-Balik 2 Muka"
                          : "Depan-Belakang 1 Halaman"}
                      </strong>{" "}
                      · Jumlah:{" "}
                      <span className="font-mono-num font-bold text-slate-900">
                        {quantity} {printMode === "side-by-side" ? "pasang" : "pcs"}
                      </span>{" "}
                      · {filters.mode === "bw" ? "Hitam-Putih Tajam" : "Warna Asli"}
                    </p>
                  </div>

                  {/* Alur Tombol Cetak sesuai Mode */}
                  {printMode !== "duplex" ? (
                    <button
                      type="button"
                      onClick={() => handleTriggerPrint(1)}
                      className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-blue-700 px-6 py-4 text-lg font-extrabold text-white transition-colors hover:bg-blue-800 cursor-pointer shadow-xs"
                    >
                      <Printer className="h-6 w-6" />
                      Cetak Sekarang (A4)
                    </button>
                  ) : (
                    <div className="space-y-4">
                      {/* Tombol 1: Cetak Halaman Depan */}
                      <button
                        type="button"
                        onClick={() => handleTriggerPrint(1)}
                        className={`w-full inline-flex items-center justify-center gap-3 rounded-xl px-6 py-4 text-base sm:text-lg font-extrabold transition-colors cursor-pointer ${
                          frontPrinted
                            ? "border-2 border-emerald-600 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                            : "bg-blue-700 text-white hover:bg-blue-800"
                        }`}
                      >
                        {frontPrinted ? (
                          <CheckCircle2 className="h-6 w-6 text-emerald-700" />
                        ) : (
                          <Printer className="h-6 w-6" />
                        )}
                        1. Cetak Halaman Depan
                      </button>

                      {/* Kotak Panduan Visual Balik Kertas Canon G2730 */}
                      <DuplexFlipGuide />

                      {/* Tombol 2: Cetak Halaman Belakang */}
                      <button
                        type="button"
                        onClick={() => handleTriggerPrint(2)}
                        className={`w-full inline-flex items-center justify-center gap-3 rounded-xl px-6 py-4 text-base sm:text-lg font-extrabold transition-colors cursor-pointer ${
                          frontPrinted
                            ? "bg-blue-700 text-white hover:bg-blue-800"
                            : "bg-slate-900 text-white hover:bg-slate-800"
                        }`}
                      >
                        <Printer className="h-6 w-6" />
                        2. Cetak Halaman Belakang
                      </button>
                    </div>
                  )}

                  {/* Pengingat Scale 100% & Margins None */}
                  <PrinterScaleReminder />

                  {/* Tombol Reset untuk Pelanggan Berikutnya */}
                  <div className="border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      onClick={handleResetAll}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Reset / Scan Baru (Pelanggan Berikutnya)
                    </button>
                  </div>
                </div>

                {/* Panel Lipat Kalibrasi Geser Halaman Belakang (Tersimpan Otomatis di localStorage) */}
                {printMode === "duplex" && (
                  <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setCalibrationOpen((v) => !v)}
                      className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <SlidersHorizontal className="h-4 w-4 text-slate-600" />
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            Kalibrasi Geser Halaman Belakang (mm)
                          </p>
                          <p className="font-mono-num text-xs text-slate-500 mt-0.5">
                            X: {calibration.offsetX >= 0 ? `+${calibration.offsetX.toFixed(1)}` : calibration.offsetX.toFixed(1)} mm · Y:{" "}
                            {calibration.offsetY >= 0 ? `+${calibration.offsetY.toFixed(1)}` : calibration.offsetY.toFixed(1)} mm · Tersimpan otomatis
                          </p>
                        </div>
                      </div>
                      {calibrationOpen ? (
                        <ChevronUp className="h-5 w-5 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-slate-500 shrink-0" />
                      )}
                    </button>

                    {calibrationOpen && (
                      <div className="border-t border-slate-200 px-5 py-4 space-y-4 bg-slate-50/50">
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Jika cetakan sisi belakang sedikit meleset akibat tarikan roller Canon G2730, atur pergeseran di bawah ini. Pengaturan otomatis disimpan untuk pemakaian berikutnya.
                        </p>

                        {/* Offset X */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                              htmlFor="calib-x"
                              className="text-xs font-bold text-slate-800"
                            >
                              Geser Kiri / Kanan (Offset X)
                            </label>
                            <span className="font-mono-num text-xs font-bold text-blue-700">
                              {calibration.offsetX > 0
                                ? `+${calibration.offsetX.toFixed(1)} mm (Kanan)`
                                : calibration.offsetX < 0
                                ? `${calibration.offsetX.toFixed(1)} mm (Kiri)`
                                : "0,0 mm (Tengah)"}
                            </span>
                          </div>
                          <input
                            id="calib-x"
                            type="range"
                            min={-5}
                            max={5}
                            step={0.5}
                            value={calibration.offsetX}
                            onChange={(e) => {
                              setCalibration((prev) => ({
                                ...prev,
                                offsetX: parseFloat(e.target.value),
                              }));
                              setPreviewPage(2);
                            }}
                            className="w-full accent-blue-700 cursor-pointer"
                          />
                          <div className="flex justify-between font-mono-num text-[11px] text-slate-400">
                            <span>-5,0 mm</span>
                            <span>0 mm</span>
                            <span>+5,0 mm</span>
                          </div>
                        </div>

                        {/* Offset Y */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                              htmlFor="calib-y"
                              className="text-xs font-bold text-slate-800"
                            >
                              Geser Atas / Bawah (Offset Y)
                            </label>
                            <span className="font-mono-num text-xs font-bold text-blue-700">
                              {calibration.offsetY > 0
                                ? `+${calibration.offsetY.toFixed(1)} mm (Bawah)`
                                : calibration.offsetY < 0
                                ? `${calibration.offsetY.toFixed(1)} mm (Atas)`
                                : "0,0 mm (Tengah)"}
                            </span>
                          </div>
                          <input
                            id="calib-y"
                            type="range"
                            min={-5}
                            max={5}
                            step={0.5}
                            value={calibration.offsetY}
                            onChange={(e) => {
                              setCalibration((prev) => ({
                                ...prev,
                                offsetY: parseFloat(e.target.value),
                              }));
                              setPreviewPage(2);
                            }}
                            className="w-full accent-blue-700 cursor-pointer"
                          />
                          <div className="flex justify-between font-mono-num text-[11px] text-slate-400">
                            <span>-5,0 mm</span>
                            <span>0 mm</span>
                            <span>+5,0 mm</span>
                          </div>
                        </div>

                        {(calibration.offsetX !== 0 || calibration.offsetY !== 0) && (
                          <button
                            type="button"
                            onClick={() => setCalibration({ offsetX: 0, offsetY: 0 })}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Kembalikan ke 0,0 mm
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Modal Crop Manual */}
        {cropModalSide && activeModalAsset && (
          <ManualCropModal
            isOpen={Boolean(cropModalSide)}
            sideLabel={
              cropModalSide === "front" ? "Sisi Depan KTP" : "Sisi Belakang KTP"
            }
            originalUrl={activeModalAsset.originalUrl}
            initialCrop={activeModalAsset.crop}
            onClose={() => setCropModalSide(null)}
            onSave={handleSaveManualCrop}
          />
        )}
        <OfflineIndicator />
      </div>

      {/* =================================================================
          KANVAS CETAK KHUSUS @media print (Unit milimeter murni, 1 halaman)
          ================================================================= */}
      <PrintOnlyA4Sheet
        mode={printMode}
        quantity={quantity}
        targetPage={printMode === "duplex" ? printTargetPage : 1}
        frontUrl={frontAsset?.processedUrl ?? null}
        backUrl={effectiveBackUrl}
        showCutLines={showCutLines}
        calibration={calibration}
      />
    </>
  );
}
