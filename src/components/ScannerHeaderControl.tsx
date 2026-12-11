import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Settings,
  WifiOff,
  X,
} from "lucide-react";
import type {
  ScannerBridgeSettings,
  ScannerConnectionState,
  ScannerDpi,
} from "../hooks/useScannerBridge";
import { DEFAULT_SCANNER_SETTINGS } from "../hooks/useScannerBridge";
import { downloadWindowsScannerBridgeBat } from "../utils/scannerBridgeScript";

interface ScannerHeaderControlProps {
  status: ScannerConnectionState;
  scannerName: string;
  settings: ScannerBridgeSettings;
  onRefreshStatus: () => void;
  onSaveSettings: (next: ScannerBridgeSettings) => void;
}

export const ScannerHeaderControl: React.FC<ScannerHeaderControlProps> = ({
  status,
  scannerName,
  settings,
  onRefreshStatus,
  onSaveSettings,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState(settings.bridgeUrl);
  const [draftDpi, setDraftDpi] = useState<ScannerDpi>(settings.dpi);

  useEffect(() => {
    if (modalOpen) {
      setDraftUrl(settings.bridgeUrl);
      setDraftDpi(settings.dpi);
    }
  }, [modalOpen, settings.bridgeUrl, settings.dpi]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      bridgeUrl: draftUrl.trim() || DEFAULT_SCANNER_SETTINGS.bridgeUrl,
      dpi: draftDpi,
    });
    setModalOpen(false);
  };

  return (
    <>
      {/* Baris Status Scanner Ringkas di Bagian Bawah Header */}
      <div className="border-t border-slate-200/80 bg-slate-50/90">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8 py-1.5 text-xs">
          {/* Indikator Status Scanner */}
          <div className="flex items-center gap-2 min-w-0">
            {status === "checking" && (
              <div className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700 shrink-0" />
                <span>Mengecek koneksi scanner lokal...</span>
              </div>
            )}

            {status === "connected" && (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="truncate">
                  Scanner Siap: {scannerName || "Scanner Lokal"}
                </span>
              </div>
            )}

            {status === "disconnected" && (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-900">
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>Scanner Lokal Belum Aktif</span>
              </div>
            )}

            <span className="hidden sm:inline font-mono-num text-slate-500">
              · {settings.dpi} DPI ({settings.dpi === 200 ? "Cepat" : "Tajam"})
            </span>
          </div>

          {/* Tombol Kecil Cek Ulang & Pengaturan Scanner */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshStatus}
              disabled={status === "checking"}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3 w-3 ${status === "checking" ? "animate-spin" : ""}`}
              />
              Cek Ulang
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              aria-label="Pengaturan Scanner Lokal"
              title="Atur alamat jembatan scanner & resolusi DPI"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5 text-slate-600" />
              <span className="hidden sm:inline">Atur Scanner</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal Pengaturan Server Jembatan Scanner & Resolusi DPI */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan Scanner Lokal"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Pengaturan Scanner Lokal
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hubungkan ke jembatan scanner Windows (JALANKAN-SCANNER.bat)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup pengaturan scanner"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Alamat Server Lokal */}
              <div>
                <label
                  htmlFor="scanner-bridge-url"
                  className="block text-sm font-bold text-slate-900 mb-1.5"
                >
                  Alamat Server Scanner Lokal
                </label>
                <input
                  id="scanner-bridge-url"
                  type="url"
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  placeholder="http://localhost:5055"
                  required
                  className="font-mono-num w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Bawaan: <span className="font-mono-num font-semibold">http://localhost:5055</span>
                </p>
              </div>

              {/* Pilihan Resolusi Scan */}
              <div>
                <p className="text-sm font-bold text-slate-900 mb-2">
                  Resolusi Scan (DPI)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDraftDpi(200)}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      draftDpi === 200
                        ? "border-blue-700 bg-blue-50/70 ring-1 ring-blue-700"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <p className="font-mono-num text-sm font-extrabold text-slate-900">
                      200 DPI
                    </p>
                    <p className="text-xs font-semibold text-blue-700 mt-0.5">
                      Cepat (Default)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Scan 5–8 detik, cocok untuk antrean cepat.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraftDpi(300)}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      draftDpi === 300
                        ? "border-blue-700 bg-blue-50/70 ring-1 ring-blue-700"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <p className="font-mono-num text-sm font-extrabold text-slate-900">
                      300 DPI
                    </p>
                    <p className="text-xs font-semibold text-blue-700 mt-0.5">
                      Tajam
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Detail teks paling tajam untuk cetak warna/B&amp;W.
                    </p>
                  </button>
                </div>
              </div>

              {/* Unduh File JALANKAN-SCANNER.bat versi stabil Canon G2730 */}
              <div className="border-t border-slate-200 pt-4 space-y-2">
                <p className="text-xs font-bold text-slate-900">
                  Butuh Jembatan Scanner Windows (Canon G2730 / Epson / HP)?
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Unduh file <span className="font-mono-num font-semibold">JALANKAN-SCANNER.bat</span> versi perbaikan (bebas error <span className="font-mono-num">Specified cast is not valid</span>) lalu klik dua kali di PC kasir.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    let portNum = 5055;
                    try {
                      const u = new URL(draftUrl);
                      if (u.port) portNum = parseInt(u.port, 10) || 5055;
                    } catch {
                      // default 5055
                    }
                    downloadWindowsScannerBridgeBat(portNum);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  Download JALANKAN-SCANNER.bat (Versi Perbaikan)
                </button>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-6 py-3.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraftUrl(DEFAULT_SCANNER_SETTINGS.bridgeUrl);
                  setDraftDpi(DEFAULT_SCANNER_SETTINGS.dpi);
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Reset Bawaan
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  Simpan &amp; Cek
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
