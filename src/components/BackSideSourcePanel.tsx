import React, { useRef } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  RotateCcw,
  ScanLine,
  Upload,
} from "lucide-react";
import type { BackSourceMode, KtpImageAsset, PrintMode } from "../types";
import type { ScannerDpi } from "../hooks/useScannerBridge";
import { KtpUploadBox } from "./KtpUploadBox";

interface BackSideSourcePanelProps {
  printMode: PrintMode;
  backSourceMode: BackSourceMode;
  onChangeBackSourceMode: (mode: BackSourceMode) => void;
  /** Preview URL (sudah terfilter B&W/Warna) untuk Opsi 1: Belakang e-KTP Bawaan/Tersimpan */
  defaultBackPreviewUrl: string;
  hasCustomPermanentBack: boolean;
  isSavingPermanentBack: boolean;
  permanentBackMessage: string | null;
  permanentBackError: string | null;
  onUploadPermanentBack: (file: File) => void;
  onRestoreBuiltInBack: () => void;
  /** Props Opsi 2: Upload Manual (SIM/BPJS/NPWP) */
  manualBackAsset: KtpImageAsset | null;
  manualBackProcessing: boolean;
  manualBackAiLoading: boolean;
  manualBackError: string | null;
  onSelectManualBackFile: (file: File) => void;
  onOpenManualBackCrop: () => void;
  onRunManualBackAiDetect: () => void;
  onLoadSampleBack: () => void;
  /** Props Scan Langsung dari Printer (khusus tab Upload Manual Sisi Belakang) */
  scannerConnected: boolean;
  scannerDpi: ScannerDpi;
  isScanningBack: boolean;
  scanBackError: string | null;
  onScanBackFromPrinter: () => void;
}

export const BackSideSourcePanel: React.FC<BackSideSourcePanelProps> = ({
  printMode,
  backSourceMode,
  onChangeBackSourceMode,
  defaultBackPreviewUrl,
  hasCustomPermanentBack,
  isSavingPermanentBack,
  permanentBackMessage,
  permanentBackError,
  onUploadPermanentBack,
  onRestoreBuiltInBack,
  manualBackAsset,
  manualBackProcessing,
  manualBackAiLoading,
  manualBackError,
  onSelectManualBackFile,
  onOpenManualBackCrop,
  onRunManualBackAiDetect,
  onLoadSampleBack,
  scannerConnected,
  scannerDpi,
  isScanningBack,
  scanBackError,
  onScanBackFromPrinter,
}) => {
  const permanentInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Sumber Sisi Belakang Kartu
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Digunakan untuk mode{" "}
          {printMode === "duplex"
            ? "Bolak-Balik 2 Muka"
            : "Depan-Belakang 1 Halaman"}
          .
        </p>
      </div>

      {/* Toggle / Tab 2 Opsi Sumber Sisi Belakang */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1.5">
        <button
          type="button"
          onClick={() => onChangeBackSourceMode("default-ektp")}
          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            backSourceMode === "default-ektp"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <CreditCard className="h-4 w-4 shrink-0" />
          <span className="truncate">Belakang e-KTP Bawaan</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeBackSourceMode("manual-upload")}
          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            backSourceMode === "manual-upload"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span className="truncate">Upload Manual (SIM/BPJS/NPWP)</span>
        </button>
      </div>

      {/* OPSI 1 (DEFAULT): PAKAI BELAKANG e-KTP BAWAAN (OTOMATIS) */}
      {backSourceMode === "default-ektp" ? (
        <div className="space-y-4">
          <input
            ref={permanentInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && file.type.startsWith("image/")) {
                onUploadPermanentBack(file);
              }
              e.target.value = "";
            }}
          />

          <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-3.5">
            <div className="mx-auto max-w-[360px]">
              <div
                className="relative w-full overflow-hidden rounded-lg border border-slate-300 bg-white shadow-xs"
                style={{ aspectRatio: "85.6 / 54" }}
              >
                {defaultBackPreviewUrl && (
                  <img
                    src={defaultBackPreviewUrl}
                    alt="Pratinjau sisi belakang e-KTP aktif"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-fill"
                  />
                )}
                {isSavingPermanentBack && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/60 text-white backdrop-blur-[1px]">
                    <Loader2 className="h-7 w-7 animate-spin mb-1.5" />
                    <span className="text-xs font-semibold">
                      Auto-Crop &amp; menyimpan permanen...
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 flex items-start gap-2 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
              <span>
                {permanentBackMessage
                  ? permanentBackMessage
                  : hasCustomPermanentBack
                  ? "Otomatis aktif · Menggunakan scan belakang e-KTP asli (tersimpan permanen)."
                  : "Otomatis aktif · Menggunakan pola belakang e-KTP bawaan (tanpa perlu scan ulang)."}
              </span>
            </div>
          </div>

          {/* Tombol Kecil Ganti Scan Belakang Asli (Simpan Permanen) & Kembalikan ke Bawaan */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSavingPermanentBack}
              onClick={() => permanentInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" />
              Ganti dengan Scan Belakang Asli (Simpan Permanen)
            </button>

            {hasCustomPermanentBack && (
              <button
                type="button"
                disabled={isSavingPermanentBack}
                onClick={onRestoreBuiltInBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                Kembalikan ke Bawaan
              </button>
            )}
          </div>

          {permanentBackError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{permanentBackError}</span>
            </div>
          )}
        </div>
      ) : (
        /* OPSI 2: UPLOAD MANUAL (UNTUK KARTU LAIN: SIM / BPJS / NPWP) */
        <div className="space-y-3.5">
          <p className="text-xs text-slate-600">
            Khusus fotocopy kartu selain e-KTP (SIM, BPJS, NPWP, Kartu Pelajar). Scan langsung dari printer atau unggah file di bawah.
          </p>

          {/* Tombol Scan Langsung Sisi Belakang */}
          <button
            type="button"
            disabled={isScanningBack || manualBackProcessing}
            onClick={onScanBackFromPrinter}
            className={`w-full inline-flex items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-extrabold text-white transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 ${
              scannerConnected
                ? "bg-emerald-700 hover:bg-emerald-800"
                : "bg-blue-700 hover:bg-blue-800"
            }`}
          >
            {isScanningBack ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>Sedang memindai dari printer... Mohon tunggu 5–15 detik.</span>
              </>
            ) : (
              <>
                <ScanLine className="h-4 w-4 shrink-0" />
                <span>Scan Sisi Belakang ({scannerDpi} DPI)</span>
              </>
            )}
          </button>

          {scanBackError && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 leading-relaxed">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{scanBackError}</span>
            </div>
          )}

          <KtpUploadBox
            sideLabel="Sisi Belakang Kartu"
            asset={manualBackAsset}
            isProcessing={manualBackProcessing || isScanningBack}
            isAiDetecting={manualBackAiLoading}
            errorMessage={manualBackError}
            compact
            onSelectFile={onSelectManualBackFile}
            onOpenManualCrop={onOpenManualBackCrop}
            onRunAiDetect={onRunManualBackAiDetect}
            onLoadSample={onLoadSampleBack}
          />
        </div>
      )}
    </div>
  );
};
