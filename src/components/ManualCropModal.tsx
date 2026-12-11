import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Loader2,
  RotateCcw,
  RotateCw,
  ScanSearch,
  Sparkles,
  X,
} from "lucide-react";
import type { CropState, Rotation90 } from "../types";
import { KTP_ASPECT_RATIO } from "../utils/printLayout";
import {
  autoDetectKtpCanvas,
  createRotatedCanvas,
  detectKtpWithGeminiAI,
  fitCropToKtpRatio,
  loadImageElement,
} from "../utils/ktpImageProcessor";

interface ManualCropModalProps {
  isOpen: boolean;
  sideLabel: string;
  originalUrl: string;
  initialCrop: CropState;
  onClose: () => void;
  onSave: (crop: CropState, source: "manual" | "canvas" | "ai", note: string) => void;
}

type DragHandle = "move" | "nw" | "ne" | "sw" | "se";

export const ManualCropModal: React.FC<ManualCropModalProps> = ({
  isOpen,
  sideLabel,
  originalUrl,
  initialCrop,
  onClose,
  onSave,
}) => {
  const [crop, setCrop] = useState<CropState>(initialCrop);
  const [stageUrl, setStageUrl] = useState<string>("");
  const [stageDims, setStageDims] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 700,
  });
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startCrop: CropState;
    stageRect: DOMRect;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCrop(initialCrop);
    setStatusMessage(null);
    setErrorMessage(null);
  }, [isOpen, initialCrop]);

  // Render kanvas yang sudah diputar 90° untuk ditampilkan di area crop
  useEffect(() => {
    if (!isOpen || !originalUrl) return;
    let active = true;

    loadImageElement(originalUrl)
      .then((img) => {
        if (!active) return;
        const rotated = createRotatedCanvas(img, crop.rotation90, 1200);
        setStageDims({ width: rotated.width, height: rotated.height });
        setStageUrl(rotated.toDataURL("image/jpeg", 0.9));
      })
      .catch(() => {
        if (active) setErrorMessage("Gagal memuat gambar untuk crop manual.");
      });

    return () => {
      active = false;
    };
  }, [isOpen, originalUrl, crop.rotation90]);

  if (!isOpen) return null;

  const rotateBy = (delta: 90 | -90) => {
    const nextRot = (((crop.rotation90 + delta) % 360) + 360) % 360 as Rotation90;
    // Hitung ulang kotak proporsional di pusat area gambar yang baru diputar
    const nextDims =
      delta === 90 || delta === -90
        ? { width: stageDims.height, height: stageDims.width }
        : stageDims;

    const centered = fitCropToKtpRatio(
      {
        x: Math.max(0.05, 0.5 - crop.width / 2),
        y: Math.max(0.05, 0.5 - crop.height / 2),
        width: Math.min(0.85, Math.max(0.25, crop.width)),
        height: Math.min(0.85, Math.max(0.25, crop.height)),
      },
      nextDims.width,
      nextDims.height
    );

    setCrop({
      ...centered,
      rotation90: nextRot,
      fineAngle: crop.fineAngle,
    });
    setStatusMessage(`Gambar diputar menjadi ${nextRot}°.`);
  };

  const handleAutoDetectLocal = async () => {
    try {
      setErrorMessage(null);
      const img = await loadImageElement(originalUrl);
      const res = autoDetectKtpCanvas(img);
      setCrop(res.crop);
      setStatusMessage(res.note);
    } catch {
      setErrorMessage("Gagal menjalankan deteksi otomatis.");
    }
  };

  const handleAiDetect = async () => {
    try {
      setIsAiLoading(true);
      setErrorMessage(null);
      const img = await loadImageElement(originalUrl);
      const res = await detectKtpWithGeminiAI(img);
      setCrop(res.crop);
      setStatusMessage(res.note);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Deteksi AI gagal.");
    } finally {
      setIsAiLoading(false);
    }
  };

  const handlePointerDown = (handle: DragHandle) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    dragStateRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: { ...crop },
      stageRect,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag) return;

    const { handle, startClientX, startClientY, startCrop, stageRect } = drag;
    const dxNorm = (e.clientX - startClientX) / stageRect.width;
    const dyNorm = (e.clientY - startClientY) / stageRect.height;

    const stageAspect = stageRect.width / stageRect.height;
    // Dalam koordinat ternormalisasi: (width * stageW) / (height * stageH) = KTP_ASPECT_RATIO
    // => heightNorm = widthNorm * (stageAspect / KTP_ASPECT_RATIO)
    const heightPerWidth = stageAspect / KTP_ASPECT_RATIO;
    const minW = Math.min(0.14, 0.14 / Math.max(0.5, heightPerWidth));

    if (handle === "move") {
      const nextX = Math.max(0, Math.min(1 - startCrop.width, startCrop.x + dxNorm));
      const nextY = Math.max(0, Math.min(1 - startCrop.height, startCrop.y + dyNorm));
      setCrop((prev) => ({ ...prev, x: nextX, y: nextY }));
      return;
    }

    // Resize sudut dengan rasio 85.6 : 54 terkunci ketat
    let anchorX = startCrop.x;
    let anchorY = startCrop.y;
    let proposedW = startCrop.width;

    if (handle === "se") {
      anchorX = startCrop.x;
      anchorY = startCrop.y;
      const fromX = startCrop.width + dxNorm;
      const fromY = (startCrop.height + dyNorm) / heightPerWidth;
      proposedW = Math.abs(dxNorm) >= Math.abs(dyNorm) ? fromX : fromY;
      const maxW = Math.min(1 - anchorX, (1 - anchorY) / heightPerWidth);
      proposedW = Math.max(minW, Math.min(maxW, proposedW));
      const nextH = proposedW * heightPerWidth;
      setCrop((prev) => ({ ...prev, x: anchorX, y: anchorY, width: proposedW, height: nextH }));
    } else if (handle === "sw") {
      anchorX = startCrop.x + startCrop.width;
      anchorY = startCrop.y;
      const fromX = startCrop.width - dxNorm;
      const fromY = (startCrop.height + dyNorm) / heightPerWidth;
      proposedW = Math.abs(dxNorm) >= Math.abs(dyNorm) ? fromX : fromY;
      const maxW = Math.min(anchorX, (1 - anchorY) / heightPerWidth);
      proposedW = Math.max(minW, Math.min(maxW, proposedW));
      const nextH = proposedW * heightPerWidth;
      setCrop((prev) => ({
        ...prev,
        x: anchorX - proposedW,
        y: anchorY,
        width: proposedW,
        height: nextH,
      }));
    } else if (handle === "ne") {
      anchorX = startCrop.x;
      anchorY = startCrop.y + startCrop.height;
      const fromX = startCrop.width + dxNorm;
      const fromY = (startCrop.height - dyNorm) / heightPerWidth;
      proposedW = Math.abs(dxNorm) >= Math.abs(dyNorm) ? fromX : fromY;
      const maxW = Math.min(1 - anchorX, anchorY / heightPerWidth);
      proposedW = Math.max(minW, Math.min(maxW, proposedW));
      const nextH = proposedW * heightPerWidth;
      setCrop((prev) => ({
        ...prev,
        x: anchorX,
        y: anchorY - nextH,
        width: proposedW,
        height: nextH,
      }));
    } else if (handle === "nw") {
      anchorX = startCrop.x + startCrop.width;
      anchorY = startCrop.y + startCrop.height;
      const fromX = startCrop.width - dxNorm;
      const fromY = (startCrop.height - dyNorm) / heightPerWidth;
      proposedW = Math.abs(dxNorm) >= Math.abs(dyNorm) ? fromX : fromY;
      const maxW = Math.min(anchorX, anchorY / heightPerWidth);
      proposedW = Math.max(minW, Math.min(maxW, proposedW));
      const nextH = proposedW * heightPerWidth;
      setCrop((prev) => ({
        ...prev,
        x: anchorX - proposedW,
        y: anchorY - nextH,
        width: proposedW,
        height: nextH,
      }));
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const cropCenterX = (crop.x + crop.width / 2) * 100;
  const cropCenterY = (crop.y + crop.height / 2) * 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Sesuaikan Crop Manual ${sideLabel}`}
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Sesuaikan Crop Manual — {sideLabel}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Geser kotak biru atau tarik keempat sudutnya · Rasio terkunci 85,6 × 54,0 mm
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Tutup jendela crop"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body Modal */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-y-auto">
          {/* Kanvas Interaktif Kiri */}
          <div className="lg:col-span-8 flex items-center justify-center bg-slate-900 p-4 sm:p-6 min-h-[340px]">
            {stageUrl ? (
              <div
                ref={stageRef}
                className="relative select-none overflow-hidden shadow-lg bg-slate-800"
                style={{
                  aspectRatio: `${stageDims.width} / ${stageDims.height}`,
                  maxHeight: "62vh",
                  maxWidth: "100%",
                  width: stageDims.width >= stageDims.height ? "100%" : "auto",
                  height: stageDims.height > stageDims.width ? "62vh" : "auto",
                }}
              >
                {/* Gambar latar belakang yang ikut berputar saat rotasi halus diubah */}
                <img
                  src={stageUrl}
                  alt="Area crop gambar"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="block h-full w-full object-fill pointer-events-none"
                  style={{
                    transform: `rotate(${crop.fineAngle}deg)`,
                    transformOrigin: `${cropCenterX}% ${cropCenterY}%`,
                  }}
                />

                {/* Overlay gelap di luar kotak crop dengan box-shadow super besar */}
                <div
                  onPointerDown={handlePointerDown("move")}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className="absolute cursor-move border-2 border-blue-400"
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.width * 100}%`,
                    height: `${crop.height * 100}%`,
                    boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.62)",
                    touchAction: "none",
                  }}
                >
                  {/* Garis bantu pelurusan 3x3 */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    <div className="border-r border-b border-white/35" />
                    <div className="border-r border-b border-white/35" />
                    <div className="border-b border-white/35" />
                    <div className="border-r border-b border-white/35" />
                    <div className="border-r border-b border-white/35" />
                    <div className="border-b border-white/35" />
                    <div className="border-r border-white/35" />
                    <div className="border-r border-white/35" />
                    <div />
                  </div>

                  {/* 4 Corner Handles besar & mudah disentuh */}
                  {(["nw", "ne", "sw", "se"] as const).map((corner) => {
                    const posClasses =
                      corner === "nw"
                        ? "-top-2.5 -left-2.5 cursor-nwse-resize"
                        : corner === "ne"
                        ? "-top-2.5 -right-2.5 cursor-nesw-resize"
                        : corner === "sw"
                        ? "-bottom-2.5 -left-2.5 cursor-nesw-resize"
                        : "-bottom-2.5 -right-2.5 cursor-nwse-resize";

                    return (
                      <div
                        key={corner}
                        onPointerDown={handlePointerDown(corner)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        className={`absolute h-5 w-5 rounded-full border-2 border-blue-700 bg-white shadow-md ${posClasses}`}
                        style={{ touchAction: "none" }}
                      />
                    );
                  })}
                </div>
              </div>
            ) : (
              <Loader2 className="h-8 w-8 animate-spin text-white" />
            )}
          </div>

          {/* Panel Kontrol Kanan */}
          <div className="lg:col-span-4 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-slate-200 bg-white p-5 space-y-5">
            <div className="space-y-5">
              {/* Putar 90 Derajat */}
              <div>
                <p className="text-sm font-bold text-slate-900 mb-2.5">
                  Putar Orientasi Kartu
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => rotateBy(-90)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Putar -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateBy(90)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCw className="h-4 w-4" />
                    Putar +90°
                  </button>
                </div>
              </div>

              {/* Rotasi Halus -5 s/d +5 derajat */}
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="fine-angle-slider"
                    className="text-sm font-bold text-slate-900"
                  >
                    Luruskan Kemiringan
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-sm font-semibold text-blue-700">
                      {crop.fineAngle > 0 ? `+${crop.fineAngle.toFixed(1)}°` : `${crop.fineAngle.toFixed(1)}°`}
                    </span>
                    {crop.fineAngle !== 0 && (
                      <button
                        type="button"
                        onClick={() => setCrop((prev) => ({ ...prev, fineAngle: 0 }))}
                        className="text-xs font-semibold text-slate-500 underline hover:text-slate-800 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="fine-angle-slider"
                  type="range"
                  min={-5}
                  max={5}
                  step={0.2}
                  value={crop.fineAngle}
                  onChange={(e) =>
                    setCrop((prev) => ({ ...prev, fineAngle: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-blue-700 cursor-pointer"
                />
                <div className="flex justify-between font-mono-num text-[11px] text-slate-400 mt-1">
                  <span>-5,0°</span>
                  <span>0°</span>
                  <span>+5,0°</span>
                </div>
              </div>

              {/* Deteksi Ulang Cepat */}
              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <p className="text-sm font-bold text-slate-900">Bantuan Deteksi Ulang</p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={handleAutoDetectLocal}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <ScanSearch className="h-4 w-4" />
                    Auto-Detect Cepat (Lokal)
                  </button>
                  <button
                    type="button"
                    onClick={handleAiDetect}
                    disabled={isAiLoading}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                  >
                    {isAiLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Deteksi Cerdas AI
                  </button>
                </div>
              </div>

              {statusMessage && (
                <p className="text-xs font-medium text-emerald-700">{statusMessage}</p>
              )}
              {errorMessage && (
                <p className="text-xs font-medium text-red-700">{errorMessage}</p>
              )}
            </div>

            {/* Tombol Simpan / Batal */}
            <div className="border-t border-slate-200 pt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() =>
                  onSave(
                    crop,
                    "manual",
                    crop.fineAngle !== 0
                      ? `Crop manual disimpan (putar ${crop.rotation90}°, luruskan ${crop.fineAngle.toFixed(1)}°).`
                      : `Crop manual disimpan (rasio pas 85,6 × 54 mm).`
                  )
                }
                className="flex-[1.5] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                Simpan Potongan
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
