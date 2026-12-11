import React, { useState } from "react";
import {
  Check,
  Copy,
  Download,
  Laptop,
  WifiOff,
  X,
} from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWAInstall";

export const PWAInstallButton: React.FC = () => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInIframe,
    install,
    downloadDesktopShortcut,
  } = usePWAInstall();

  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shortcutDownloaded, setShortcutDownloaded] = useState(false);

  // Sembunyikan tombol jika aplikasi sudah berjalan sebagai aplikasi PC terinstal (standalone)
  if (isInstalled) {
    return null;
  }

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(new URL("./", window.location.href).href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback jika clipboard diblokir browser
    }
  };

  const handleDownloadShortcut = () => {
    downloadDesktopShortcut();
    setShortcutDownloaded(true);
    window.setTimeout(() => setShortcutDownloaded(false), 3000);
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        <span>Install di PC</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Download dan Install Cetak KTP Cepat di PC"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white">
                  <Laptop className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Download &amp; Install di PC
                  </h2>
                  <p className="text-xs text-slate-500">
                    Bisa dibuka seperti aplikasi Windows / Mac &amp; berjalan offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Tutup panduan install"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Isi Modal */}
            <div className="p-6 space-y-5 text-sm text-slate-700">
              {isIOS ? (
                <div className="space-y-2.5">
                  <p className="font-bold text-slate-900">
                    Cara Install di iPhone / iPad (Safari):
                  </p>
                  <ol className="list-decimal pl-5 space-y-1.5 text-slate-600 leading-relaxed">
                    <li>
                      Ketuk tombol <strong className="text-slate-900">Bagikan (Share)</strong> di bilah Safari.
                    </li>
                    <li>
                      Gulir ke bawah lalu pilih{" "}
                      <strong className="text-slate-900">Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  {/* Opsi 1: Install Native PWA Chrome/Edge */}
                  <div className="space-y-2.5">
                    <p className="font-bold text-slate-900">
                      1. Install Aplikasi Desktop (Chrome / Microsoft Edge)
                    </p>
                    {isInIframe ? (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Aplikasi saat ini terbuka di jendela pratinjau. Salin link di bawah lalu buka di tab baru{" "}
                        <strong className="text-slate-800">Google Chrome</strong> atau{" "}
                        <strong className="text-slate-800">Microsoft Edge</strong>, kemudian klik tombol{" "}
                        <strong className="text-slate-800">Install di PC</strong> (atau ikon instal di ujung kanan kolom alamat).
                      </p>
                    ) : (
                      <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                        <li>
                          Klik ikon <strong className="text-slate-900">Install (komputer dengan panah bawah)</strong> di ujung kanan address bar Chrome / Edge.
                        </li>
                        <li>
                          Atau buka menu titik tiga <strong className="text-slate-900">(⋮) → Simpan dan bagikan → Instal Cetak KTP Cepat</strong>.
                        </li>
                        <li>
                          Aplikasi otomatis muncul di Desktop &amp; Start Menu dan tetap bisa dipakai{" "}
                          <strong className="text-slate-900">tanpa internet (offline)</strong>.
                        </li>
                      </ol>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="h-4 w-4 text-emerald-600" />
                            Link Aplikasi Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            Salin Link Aplikasi
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Opsi 2: Download File Launcher PC ke Desktop */}
                  <div className="border-t border-slate-200 pt-4 space-y-2.5">
                    <p className="font-bold text-slate-900">
                      2. Download File Shortcut PC (Langsung Simpan ke Desktop)
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Unduh file launcher ringan ke komputer kasir fotocopy. Simpan di Desktop Windows/Mac dan cukup klik dua kali kapan saja untuk langsung membuka aplikasi ini.
                    </p>
                    <button
                      type="button"
                      onClick={handleDownloadShortcut}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-800 cursor-pointer"
                    >
                      {shortcutDownloaded ? (
                        <>
                          <Check className="h-4 w-4" />
                          File Shortcut Berhasil Diunduh
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          Download Shortcut PC (Cetak-KTP-Cepat-PC.html)
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Footer Modal */}
            <div className="border-t border-slate-200 bg-slate-50 px-6 py-3.5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 z-40 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950 shadow-lg">
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
      <span>
        Mode Offline — Auto-Crop lokal &amp; Cetak A4 tetap berjalan normal.
      </span>
    </div>
  );
};
