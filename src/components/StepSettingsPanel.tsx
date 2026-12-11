import React from "react";
import {
  Check,
  Columns2,
  Contrast,
  Copy,
  FileText,
  Minus,
  Plus,
  RotateCcw,
  Scissors,
  Sun,
} from "lucide-react";
import type { FilterSettings, PrintMode } from "../types";
import { getMaxQuantityForMode } from "../utils/printLayout";

interface StepSettingsPanelProps {
  printMode: PrintMode;
  quantity: number;
  filters: FilterSettings;
  showCutLines: boolean;
  onChangeMode: (mode: PrintMode) => void;
  onChangeQuantity: (qty: number) => void;
  onChangeFilters: (next: FilterSettings) => void;
  onResetFilters: () => void;
  onToggleCutLines: (checked: boolean) => void;
}

const MODE_OPTIONS: Array<{
  id: PrintMode;
  title: string;
  subtitle: string;
  limitNote: string;
  icon: React.ReactNode;
}> = [
  {
    id: "single",
    title: "1 Sisi (Depan Saja)",
    subtitle: "Mencetak sisi depan KTP saja dalam 1 lembar A4.",
    limitNote: "Maksimal 10 pcs / lembar",
    icon: <FileText className="h-5 w-5" />,
  },
  {
    id: "duplex",
    title: "Bolak-Balik (2 Muka)",
    subtitle: "Manual duplex Canon G2730. Hal. 1 Depan, Hal. 2 Belakang otomatis mirror.",
    limitNote: "Maksimal 10 pcs / lembar",
    icon: <Copy className="h-5 w-5" />,
  },
  {
    id: "side-by-side",
    title: "Depan-Belakang 1 Halaman",
    subtitle: "Berdampingan di 1 lembar: Depan di kolom kiri, Belakang di kolom kanan.",
    limitNote: "Maksimal 5 pasang / lembar",
    icon: <Columns2 className="h-5 w-5" />,
  },
];

export const StepSettingsPanel: React.FC<StepSettingsPanelProps> = ({
  printMode,
  quantity,
  filters,
  showCutLines,
  onChangeMode,
  onChangeQuantity,
  onChangeFilters,
  onResetFilters,
  onToggleCutLines,
}) => {
  const maxQty = getMaxQuantityForMode(printMode);
  const presets = printMode === "side-by-side" ? [1, 2, 3, 4, 5] : [1, 2, 4, 6, 8, 10];
  const unitLabel = printMode === "side-by-side" ? "pasang" : "pcs";
  const isFilterModified = filters.brightness !== 0 || filters.contrast !== 0;

  return (
    <div className="space-y-7">
      {/* 1. Pilihan Mode Cetak (3 Kartu Besar) */}
      <section>
        <h3 className="text-base font-bold text-slate-900 mb-3">
          Pilih Mode Cetak
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {MODE_OPTIONS.map((opt) => {
            const active = printMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeMode(opt.id)}
                className={`relative flex flex-col justify-between rounded-xl border p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  active
                    ? "border-blue-700 bg-blue-50/70 ring-1 ring-blue-700"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                        active
                          ? "bg-blue-700 text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {opt.icon}
                    </span>
                    {active && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-white">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 leading-snug">
                    {opt.title}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {opt.subtitle}
                  </p>
                </div>
                <p className="mt-3 pt-2.5 border-t border-slate-200/80 font-mono-num text-[11px] font-semibold text-slate-500">
                  {opt.limitNote}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Pilihan Jumlah Cetak */}
      <section className="border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-base font-bold text-slate-900">
            Jumlah Cetak ({unitLabel})
          </h3>
          <span className="font-mono-num text-xs text-slate-500">
            Maksimal {maxQty} {unitLabel} per lembar A4
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Tombol +/- Besar */}
          <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => onChangeQuantity(Math.max(1, quantity - 1))}
              disabled={quantity <= 1}
              aria-label="Kurangi jumlah"
              className="flex h-12 w-12 items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <Minus className="h-5 w-5" />
            </button>
            <div className="flex h-12 min-w-[72px] items-center justify-center border-x border-slate-200 px-3">
              <span className="font-mono-num text-xl font-bold text-slate-900">
                {quantity}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onChangeQuantity(Math.min(maxQty, quantity + 1))}
              disabled={quantity >= maxQty}
              aria-label="Tambah jumlah"
              className="flex h-12 w-12 items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {/* Tombol Cepat */}
          <div className="flex flex-wrap items-center gap-2">
            {presets.map((val) => {
              const selected = quantity === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeQuantity(val)}
                  className={`font-mono-num h-12 min-w-[48px] rounded-xl border px-3.5 text-sm font-bold transition-colors cursor-pointer ${
                    selected
                      ? "border-blue-700 bg-blue-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {val}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Filter Kualitas Fotocopy */}
      <section className="border-t border-slate-200 pt-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            Filter Kualitas Fotocopy
          </h3>
          {isFilterModified && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
        </div>

        {/* Toggle Cepat B&W vs Warna */}
        <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-100 p-1.5">
          <button
            type="button"
            onClick={() => onChangeFilters({ ...filters, mode: "bw" })}
            className={`rounded-lg px-4 py-3 text-sm font-bold transition-colors cursor-pointer ${
              filters.mode === "bw"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Hitam-Putih Fotocopy (B&amp;W Tajam)
          </button>
          <button
            type="button"
            onClick={() => onChangeFilters({ ...filters, mode: "color" })}
            className={`rounded-lg px-4 py-3 text-sm font-bold transition-colors cursor-pointer ${
              filters.mode === "color"
                ? "bg-blue-700 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Warna Asli
          </button>
        </div>

        {/* Slider Kecerahan & Kontras */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="brightness-slider"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800"
              >
                <Sun className="h-4 w-4 text-slate-500" />
                Kecerahan (Brightness)
              </label>
              <span className="font-mono-num text-sm font-bold text-slate-900">
                {filters.brightness > 0 ? `+${filters.brightness}` : filters.brightness}
              </span>
            </div>
            <input
              id="brightness-slider"
              type="range"
              min={-50}
              max={50}
              step={2}
              value={filters.brightness}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  brightness: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-blue-700 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
              <span>Lebih Gelap</span>
              <span>Normal</span>
              <span>Lebih Terang</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="contrast-slider"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800"
              >
                <Contrast className="h-4 w-4 text-slate-500" />
                Kontras (Contrast)
              </label>
              <span className="font-mono-num text-sm font-bold text-slate-900">
                {filters.contrast > 0 ? `+${filters.contrast}` : filters.contrast}
              </span>
            </div>
            <input
              id="contrast-slider"
              type="range"
              min={-50}
              max={50}
              step={2}
              value={filters.contrast}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  contrast: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-blue-700 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
              <span>Lebih Lembut</span>
              <span>Normal</span>
              <span>Lebih Tajam</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Opsi Garis Potong Tipis */}
      <section className="border-t border-slate-200 pt-5">
        <label className="flex items-start gap-3.5 cursor-pointer select-none rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:bg-slate-100/70 transition-colors">
          <input
            type="checkbox"
            checked={showCutLines}
            onChange={(e) => onToggleCutLines(e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded border-slate-300 text-blue-700 accent-blue-700 cursor-pointer"
          />
          <div>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Scissors className="h-4 w-4 text-slate-600" />
              Tampilkan Garis Potong Tipis
            </span>
            <p className="mt-0.5 text-xs text-slate-600">
              Menambahkan garis tepi abu-abu tipis 0,2 mm tepat di sekeliling tiap KTP sebagai panduan menggunting.
            </p>
          </div>
        </label>
      </section>
    </div>
  );
};
