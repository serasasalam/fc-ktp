import React from "react";
import { ArrowLeftRight, Info } from "lucide-react";

export const DuplexFlipGuide: React.FC = () => {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-200/80 text-amber-900">
          <ArrowLeftRight className="h-4 w-4" />
        </div>
        <div className="space-y-2.5 text-sm leading-relaxed">
          <p className="font-bold text-amber-950">
            Panduan Membalik Kertas (Canon G2730)
          </p>
          <p className="text-amber-900">
            Setelah Halaman Depan keluar: Ambil kertas, balik secara{" "}
            <strong className="font-bold underline decoration-amber-600/70">
              horizontal (kiri-kanan, jangan terbalik atas-bawah)
            </strong>
            , masukkan kembali ke baki belakang Canon G2730, lalu klik tombol di bawah.
          </p>

          {/* Ilustrasi Visual Ringkas Cara Balik Kertas */}
          <div className="rounded-lg border border-amber-200/90 bg-white/80 p-3">
            <svg
              viewBox="0 0 360 76"
              className="w-full h-auto max-h-[72px]"
              role="img"
              aria-label="Diagram membalik kertas A4 secara horizontal kiri ke kanan"
            >
              {/* Kertas 1: Sisi Depan keluar */}
              <rect
                x="14"
                y="12"
                width="48"
                height="56"
                rx="3"
                fill="#FFFFFF"
                stroke="#475569"
                strokeWidth="1.5"
              />
              <rect x="20" y="18" width="16" height="10" rx="1" fill="#1D4ED8" />
              <text
                x="38"
                y="56"
                textAnchor="middle"
                fontSize="8"
                fontWeight="700"
                fill="#334155"
              >
                DEPAN
              </text>
              <text x="38" y="9" textAnchor="middle" fontSize="8" fill="#64748B">
                Atas
              </text>

              {/* Panah putar kiri-kanan */}
              <path
                d="M 80 38 C 110 18, 145 18, 175 38"
                fill="none"
                stroke="#B45309"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
              <polygon points="178,40 169,39 173,32" fill="#B45309" />
              <text
                x="128"
                y="17"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#92400E"
              >
                Balik Kiri-Kanan
              </text>
              <text
                x="128"
                y="56"
                textAnchor="middle"
                fontSize="8"
                fill="#78350F"
              >
                (Seperti membuka buku)
              </text>

              {/* Kertas 2: Masuk Baki Belakang */}
              <rect
                x="194"
                y="12"
                width="48"
                height="56"
                rx="3"
                fill="#F8FAFC"
                stroke="#1D4ED8"
                strokeWidth="1.5"
              />
              <rect x="220" y="18" width="16" height="10" rx="1" fill="#93C5FD" stroke="#1D4ED8" strokeWidth="1" />
              <text
                x="218"
                y="56"
                textAnchor="middle"
                fontSize="8"
                fontWeight="700"
                fill="#1E40AF"
              >
                BELAKANG
              </text>
              <text x="218" y="9" textAnchor="middle" fontSize="8" fill="#1D4ED8">
                Tetap Atas
              </text>

              {/* Keterangan Baki */}
              <text x="256" y="34" fontSize="9.5" fontWeight="700" fill="#0F172A">
                Masukkan ke Baki
              </text>
              <text x="256" y="48" fontSize="8.5" fill="#475569">
                Sisi kosong menghadap
              </text>
              <text x="256" y="60" fontSize="8.5" fill="#475569">
                depan (arah printer)
              </text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PrinterScaleReminder: React.FC = () => (
  <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-3 text-xs leading-relaxed text-blue-950">
    <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
    <p>
      <strong className="font-bold">Tips Printer:</strong> Pastikan pengaturan{" "}
      <strong className="font-semibold">Scale</strong> di dialog print adalah{" "}
      <span className="font-mono-num font-bold">100% / Actual Size</span> dan{" "}
      <strong className="font-semibold">Margins: None</strong>.
    </p>
  </div>
);
