import React from "react";
import type { DuplexCalibration, PrintMode, SheetSlot } from "../types";
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  KTP_HEIGHT_MM,
  KTP_WIDTH_MM,
  MARGIN_X_MM,
  MARGIN_Y_MM,
  buildSheetSlots,
} from "../utils/printLayout";

interface A4PreviewSheetProps {
  mode: PrintMode;
  quantity: number;
  page: 1 | 2;
  frontUrl: string | null;
  backUrl: string | null;
  showCutLines: boolean;
  calibration: DuplexCalibration;
}

/**
 * Pratinjau interaktif kertas A4 (210mm x 297mm) di layar secara proporsional.
 * Menampilkan posisi presisi tiap KTP, garis margin aman Canon G2730, dan indikator mirror halaman belakang.
 */
export const A4PreviewSheet: React.FC<A4PreviewSheetProps> = ({
  mode,
  quantity,
  page,
  frontUrl,
  backUrl,
  showCutLines,
  calibration,
}) => {
  const slots = buildSheetSlots(mode, quantity, page, calibration);

  // Semua 10 slot kosong untuk visualisasi grid 2x5
  const emptyGridSlots: Array<{ row: number; col: number; key: string }> = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 2; c++) {
      emptyGridSlots.push({ row: r, col: c, key: `${r}-${c}` });
    }
  }

  const slotMap = new Map<string, SheetSlot>();
  for (const s of slots) {
    slotMap.set(`${s.row}-${s.col}`, s);
  }

  const toPctX = (mm: number) => `${(mm / A4_WIDTH_MM) * 100}%`;
  const toPctY = (mm: number) => `${(mm / A4_HEIGHT_MM) * 100}%`;

  const cardWidthPct = toPctX(KTP_WIDTH_MM);
  const cardHeightPct = toPctY(KTP_HEIGHT_MM);

  return (
    <div className="mx-auto w-full max-w-[460px]">
      <div
        className="relative w-full overflow-hidden rounded-sm border border-slate-300 bg-white shadow-md"
        style={{ aspectRatio: `${A4_WIDTH_MM} / ${A4_HEIGHT_MM}` }}
      >
        {/* Area batas margin kertas (hanya visualisasi tipis di layar) */}
        <div
          className="pointer-events-none absolute border border-dashed border-slate-200/80"
          style={{
            left: toPctX(MARGIN_X_MM),
            top: toPctY(MARGIN_Y_MM),
            right: toPctX(MARGIN_X_MM),
            bottom: toPctY(MARGIN_Y_MM),
          }}
        />

        {/* Outline slot kosong agar operator mudah membayangkan grid 2x5 */}
        {emptyGridSlots.map(({ row, col, key }) => {
          if (slotMap.has(key)) return null;
          const leftMm = MARGIN_X_MM + col * (KTP_WIDTH_MM + 8);
          const topMm = MARGIN_Y_MM + row * (KTP_HEIGHT_MM + 2);
          return (
            <div
              key={key}
              className="pointer-events-none absolute flex items-center justify-center border border-dashed border-slate-200 bg-slate-50/40"
              style={{
                left: toPctX(leftMm),
                top: toPctY(topMm),
                width: cardWidthPct,
                height: cardHeightPct,
              }}
            >
              <span className="font-mono-num text-[10px] text-slate-300">
                Kosong
              </span>
            </div>
          );
        })}

        {/* Slot KTP yang akan dicetak */}
        {slots.map((slot) => {
          const imgSrc = slot.side === "front" ? frontUrl : backUrl;
          return (
            <div
              key={slot.id}
              className="absolute overflow-hidden bg-white"
              style={{
                left: toPctX(slot.leftMm),
                top: toPctY(slot.topMm),
                width: cardWidthPct,
                height: cardHeightPct,
                border: showCutLines
                  ? "1px solid #64748b"
                  : "1px solid rgba(148, 163, 184, 0.25)",
                boxSizing: "border-box",
              }}
            >
              {imgSrc ? (
                <img
                  src={imgSrc}
                  alt={`KTP ${slot.side === "front" ? "Depan" : "Belakang"} #${slot.indexNumber}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-fill block"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-slate-100 text-[10px] font-medium text-slate-500">
                  {slot.side === "front" ? "Depan" : "Belakang"} belum diunggah
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface PrintOnlyA4SheetProps {
  mode: PrintMode;
  quantity: number;
  targetPage: 1 | 2;
  frontUrl: string | null;
  backUrl: string | null;
  showCutLines: boolean;
  calibration: DuplexCalibration;
}

/**
 * Elemen cetak mutlak berbasis unit MILIMETER MURNI (mm).
 * Hanya tampil saat @media print (disembunyikan di layar).
 * Memastikan tidak ada padding/header/UI aplikasi yang ikut tercetak dan ukuran tiap KTP tepat 85.6mm x 54mm.
 */
export const PrintOnlyA4Sheet: React.FC<PrintOnlyA4SheetProps> = ({
  mode,
  quantity,
  targetPage,
  frontUrl,
  backUrl,
  showCutLines,
  calibration,
}) => {
  const slots = buildSheetSlots(mode, quantity, targetPage, calibration);

  return (
    <div
      className="print-only-sheet"
      style={{
        width: `${A4_WIDTH_MM}mm`,
        height: `${A4_HEIGHT_MM}mm`,
        position: "relative",
        margin: 0,
        padding: 0,
        backgroundColor: "#ffffff",
        overflow: "hidden",
      }}
    >
      {slots.map((slot) => {
        const imgSrc = slot.side === "front" ? frontUrl : backUrl;
        if (!imgSrc) return null;
        return (
          <div
            key={slot.id}
            style={{
              position: "absolute",
              left: `${slot.leftMm}mm`,
              top: `${slot.topMm}mm`,
              width: `${KTP_WIDTH_MM}mm`,
              height: `${KTP_HEIGHT_MM}mm`,
              boxSizing: "border-box",
              border: showCutLines ? "0.2mm solid #64748b" : "none",
              overflow: "hidden",
              margin: 0,
              padding: 0,
            }}
          >
            <img
              src={imgSrc}
              alt=""
              style={{
                width: "100%",
                height: "100%",
                objectFit: "fill",
                display: "block",
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
