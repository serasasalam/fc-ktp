import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Crop,
  ImagePlus,
  Loader2,
  RefreshCw,
  ScanSearch,
  Upload,
} from "lucide-react";
import type { KtpImageAsset } from "../types";

interface KtpUploadBoxProps {
  sideLabel: string;
  asset: KtpImageAsset | null;
  isProcessing: boolean;
  isAiDetecting: boolean;
  errorMessage: string | null;
  compact?: boolean;
  onSelectFile: (file: File) => void;
  onOpenManualCrop: () => void;
  onRunAiDetect: () => void;
  onLoadSample?: () => void;
}

export const KtpUploadBox: React.FC<KtpUploadBoxProps> = ({
  sideLabel,
  asset,
  isProcessing,
  isAiDetecting,
  errorMessage,
  compact = false,
  onSelectFile,
  onOpenManualCrop,
  onRunAiDetect,
  onLoadSample,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith("image/")) return;
    onSelectFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const triggerFilePicker = () => {
    inputRef.current?.click();
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!asset ? (
        <div
          onClick={triggerFilePicker}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              triggerFilePicker();
            }
          }}
          className={`group relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
            compact ? "min-h-[240px] p-6" : "min-h-[320px] p-8"
          } ${
            isDragging
              ? "border-blue-600 bg-blue-50/70"
              : "border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/30"
          }`}
        >
          {isProcessing ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-blue-700" />
              <p className="text-base font-semibold text-slate-900">
                Mendeteksi & memotong KTP secara otomatis...
              </p>
              <p className="text-sm text-slate-500">
                Menyesuaikan ukuran standar 85,6 × 54 mm
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center max-w-md">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-blue-700 text-white transition-transform duration-150 group-hover:scale-105">
                <Upload className="h-7 w-7" />
              </div>
              <p className="text-lg font-bold text-slate-900">
                Klik untuk Pilih Gambar {sideLabel}
              </p>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Atau seret file hasil scan ke kotak ini, atau tekan{" "}
                <kbd className="font-mono-num rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                  Ctrl+V
                </kbd>{" "}
                langsung dari clipboard.
              </p>
              <p className="mt-3 text-xs text-slate-500">
                Mendukung hasil scan flatbed A4 penuh · Auto-Crop · Auto-Putar 90°
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hasil Crop KTP pada Rasio Asli 85.6 : 54 */}
          <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-4">
            <div className="mx-auto max-w-[440px]">
              <div
                className="relative w-full overflow-hidden rounded-lg bg-white border border-slate-300 shadow-xs"
                style={{ aspectRatio: "85.6 / 54" }}
              >
                <img
                  src={asset.processedUrl}
                  alt={`Hasil crop ${sideLabel}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-fill"
                />
                {(isProcessing || isAiDetecting) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/60 text-white backdrop-blur-[1px]">
                    <Loader2 className="h-8 w-8 animate-spin mb-2" />
                    <span className="text-sm font-semibold">
                      {isAiDetecting ? "Menjalankan Deteksi Cerdas AI..." : "Memproses gambar..."}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>{asset.detectNote}</span>
              </div>
              <span className="font-mono-num text-slate-500">
                85,6 × 54,0 mm · 300 DPI
              </span>
            </div>
          </div>

          {/* Tombol Aksi Utama untuk Gambar Terunggah */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenManualCrop}
              disabled={isProcessing || isAiDetecting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Crop className="h-4 w-4" />
              Sesuaikan Crop Manual
            </button>

            <button
              type="button"
              onClick={onRunAiDetect}
              disabled={isProcessing || isAiDetecting}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isAiDetecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ScanSearch className="h-4 w-4" />
              )}
              Deteksi Cerdas AI
            </button>

            <button
              type="button"
              onClick={triggerFilePicker}
              disabled={isProcessing || isAiDetecting}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
              Ganti Gambar
            </button>
          </div>
        </div>
      )}

      {!asset && onLoadSample && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Belum ada file scan di komputer? Coba simulasi hasil scan flatbed A4.
          </p>
          <button
            type="button"
            onClick={onLoadSample}
            disabled={isProcessing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Muat Contoh Scan A4
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};
