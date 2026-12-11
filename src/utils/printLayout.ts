import type { DuplexCalibration, PrintMode, SheetSlot } from "../types";

/**
 * Standar dimensi kertas A4 dan e-KTP Indonesia (dalam milimeter murni).
 * Verifikasi simetri horizontal:
 *   15.4 + 85.6 + 8.0 + 85.6 + 15.4 = 210.0 mm
 * Verifikasi simetri vertikal:
 *   9.5 + (5 * 54.0) + (4 * 2.0) + 9.5 = 9.5 + 270.0 + 8.0 + 9.5 = 297.0 mm
 */
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

export const KTP_WIDTH_MM = 85.6;
export const KTP_HEIGHT_MM = 54.0;
export const KTP_ASPECT_RATIO = KTP_WIDTH_MM / KTP_HEIGHT_MM;

export const MARGIN_X_MM = 15.4;
export const MARGIN_Y_MM = 9.5;
export const GAP_X_MM = 8.0;
export const GAP_Y_MM = 2.0;

export const MAX_COLS = 2;
export const MAX_ROWS = 5;

export function getMaxQuantityForMode(mode: PrintMode): number {
  return mode === "side-by-side" ? 5 : 10;
}

export function getSlotPositionMm(
  row: number,
  col: number,
  offsetX = 0,
  offsetY = 0
): { leftMm: number; topMm: number } {
  const leftMm = Number((MARGIN_X_MM + col * (KTP_WIDTH_MM + GAP_X_MM) + offsetX).toFixed(2));
  const topMm = Number((MARGIN_Y_MM + row * (KTP_HEIGHT_MM + GAP_Y_MM) + offsetY).toFixed(2));
  return { leftMm, topMm };
}

/**
 * Menghitung penempatan slot KTP pada Halaman 1 atau Halaman 2.
 * Pada mode 'duplex' (Bolak-Balik 2 Muka), Halaman 2 melakukan mirroring horizontal antar kolom:
 * Slot Kiri (col 0) di Halaman 1 -> berpasangan dengan Slot Kanan (col 1) di Halaman 2,
 * sehingga saat kertas dibalik horizontal kiri-kanan ke baki belakang Canon G2730,
 * sisi belakang jatuh tepat di balik sisi depan (termasuk untuk jumlah ganjil 1, 3, 5, 7, 9).
 */
export function buildSheetSlots(
  mode: PrintMode,
  quantity: number,
  page: 1 | 2,
  calibration: DuplexCalibration = { offsetX: 0, offsetY: 0 }
): SheetSlot[] {
  const safeQty = Math.max(1, Math.min(quantity, getMaxQuantityForMode(mode)));
  const slots: SheetSlot[] = [];

  if (mode === "single") {
    if (page !== 1) return [];
    for (let i = 0; i < safeQty; i++) {
      const row = Math.floor(i / 2);
      const col = i % 2;
      const { leftMm, topMm } = getSlotPositionMm(row, col);
      slots.push({
        id: `p1-${i}`,
        row,
        col,
        leftMm,
        topMm,
        side: "front",
        indexNumber: i + 1,
      });
    }
    return slots;
  }

  if (mode === "side-by-side") {
    if (page !== 1) return [];
    for (let r = 0; r < safeQty; r++) {
      const frontPos = getSlotPositionMm(r, 0);
      const backPos = getSlotPositionMm(r, 1);
      slots.push({
        id: `sbs-f-${r}`,
        row: r,
        col: 0,
        leftMm: frontPos.leftMm,
        topMm: frontPos.topMm,
        side: "front",
        indexNumber: r + 1,
      });
      slots.push({
        id: `sbs-b-${r}`,
        row: r,
        col: 1,
        leftMm: backPos.leftMm,
        topMm: backPos.topMm,
        side: "back",
        indexNumber: r + 1,
      });
    }
    return slots;
  }

  // mode === 'duplex'
  for (let i = 0; i < safeQty; i++) {
    const row = Math.floor(i / 2);
    const frontCol = i % 2;
    if (page === 1) {
      const { leftMm, topMm } = getSlotPositionMm(row, frontCol);
      slots.push({
        id: `dup-p1-${i}`,
        row,
        col: frontCol,
        leftMm,
        topMm,
        side: "front",
        indexNumber: i + 1,
      });
    } else {
      // Mirroring horizontal antar kolom + kalibrasi geser Canon G2730
      const mirroredCol = 1 - frontCol;
      const { leftMm, topMm } = getSlotPositionMm(
        row,
        mirroredCol,
        calibration.offsetX,
        calibration.offsetY
      );
      slots.push({
        id: `dup-p2-${i}`,
        row,
        col: mirroredCol,
        leftMm,
        topMm,
        side: "back",
        indexNumber: i + 1,
      });
    }
  }

  return slots;
}
