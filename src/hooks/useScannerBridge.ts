import { useCallback, useEffect, useState } from "react";

export type ScannerDpi = 200 | 300;

export interface ScannerBridgeSettings {
  bridgeUrl: string;
  dpi: ScannerDpi;
}

export type ScannerConnectionState = "checking" | "connected" | "disconnected";

const SCANNER_STORAGE_KEY = "cetak_ktp_cepat_scanner_bridge_v1";

export const DEFAULT_SCANNER_SETTINGS: ScannerBridgeSettings = {
  bridgeUrl: "http://localhost:5055",
  dpi: 200,
};

function normalizeBridgeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_SCANNER_SETTINGS.bridgeUrl;
  return trimmed.replace(/\/+$/, "");
}

function loadScannerSettings(): ScannerBridgeSettings {
  try {
    const raw = localStorage.getItem(SCANNER_STORAGE_KEY);
    if (!raw) return DEFAULT_SCANNER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ScannerBridgeSettings>;
    const bridgeUrl =
      typeof parsed.bridgeUrl === "string" && parsed.bridgeUrl.trim()
        ? normalizeBridgeUrl(parsed.bridgeUrl)
        : DEFAULT_SCANNER_SETTINGS.bridgeUrl;
    const dpi: ScannerDpi = parsed.dpi === 300 ? 300 : 200;
    return { bridgeUrl, dpi };
  } catch {
    return DEFAULT_SCANNER_SETTINGS;
  }
}

interface StatusResponsePayload {
  connected?: boolean;
  scannerName?: string;
  scanner?: string;
  name?: string;
  device?: string;
  printer?: string;
  message?: string;
}

export function useScannerBridge() {
  const [settings, setSettings] =
    useState<ScannerBridgeSettings>(loadScannerSettings);
  const [status, setStatus] = useState<ScannerConnectionState>("checking");
  const [scannerName, setScannerName] = useState<string>("");

  const checkStatus = useCallback(
    async (overrideUrl?: string) => {
      const targetUrl = normalizeBridgeUrl(overrideUrl ?? settings.bridgeUrl);
      setStatus("checking");

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);

      try {
        const res = await fetch(`${targetUrl}/status`, {
          method: "GET",
          signal: controller.signal,
          cache: "no-store",
        });

        if (!res.ok) {
          setStatus("disconnected");
          setScannerName("");
          return false;
        }

        const data = (await res.json()) as StatusResponsePayload;
        if (data && data.connected === true) {
          const detectedName =
            (
              data.scannerName ||
              data.scanner ||
              data.name ||
              data.device ||
              data.printer ||
              ""
            ).trim() || "Scanner Lokal";
          setScannerName(detectedName);
          setStatus("connected");
          return true;
        }

        setStatus("disconnected");
        setScannerName("");
        return false;
      } catch {
        setStatus("disconnected");
        setScannerName("");
        return false;
      } finally {
        window.clearTimeout(timeoutId);
      }
    },
    [settings.bridgeUrl]
  );

  // Otomatis cek status scanner saat aplikasi dibuka
  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const updateSettings = useCallback(
    (next: ScannerBridgeSettings) => {
      const normalized: ScannerBridgeSettings = {
        bridgeUrl: normalizeBridgeUrl(next.bridgeUrl),
        dpi: next.dpi === 300 ? 300 : 200,
      };
      setSettings(normalized);
      try {
        localStorage.setItem(SCANNER_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // Abaikan jika localStorage penuh/diblokir
      }
      checkStatus(normalized.bridgeUrl);
    },
    [checkStatus]
  );

  /**
   * Memanggil GET ${bridgeUrl}/scan?dpi=${dpi} dan mengubah hasil image/jpeg menjadi File
   * siap masuk ke pipeline Auto-Detect & Auto-Crop yang sudah ada.
   */
  const scanFromPrinter = useCallback(
    async (sideLabel: "depan" | "belakang"): Promise<File> => {
      const targetUrl = normalizeBridgeUrl(settings.bridgeUrl);
      const controller = new AbortController();
      // Waktu tunggu pemindaian flatbed hingga 60 detik
      const timeoutId = window.setTimeout(() => controller.abort(), 60000);

      try {
        const response = await fetch(
          `${targetUrl}/scan?dpi=${settings.dpi}`,
          {
            method: "GET",
            signal: controller.signal,
            cache: "no-store",
          }
        );

        if (!response.ok) {
          let serverDetail = "";
          try {
            const contentType = response.headers.get("content-type") || "";
            if (contentType.includes("application/json")) {
              const errJson = (await response.json()) as {
                error?: string;
                message?: string;
              };
              serverDetail = errJson.error || errJson.message || "";
            } else {
              serverDetail = (await response.text()).slice(0, 140).trim();
            }
          } catch {
            // Abaikan error parsing detail
          }

          const isWiaCastError = /specified cast is not valid/i.test(serverDetail);
          if (isWiaCastError) {
            throw new Error(
              "Scanner terhubung & mulai memindai, tetapi skrip jembatan lama gagal mengonversi gambar dari driver Canon (Specified cast is not valid). Silakan klik tombol unduh JALANKAN-SCANNER.bat versi perbaikan di bawah ini lalu jalankan ulang."
            );
          }

          throw new Error(
            serverDetail
              ? `Scanner gagal memindai (${serverDetail}). Pastikan printer menyala, tutup scanner rapi, dan file JALANKAN-SCANNER.bat aktif.`
              : "Scanner gagal memindai. Pastikan printer sudah menyala dan file JALANKAN-SCANNER.bat sedang berjalan."
          );
        }

        const blob = await response.blob();
        if (!blob || blob.size < 500) {
          throw new Error(
            "Hasil scan kosong atau tidak terbaca. Pastikan KTP sudah diletakkan di kaca scanner dan coba lagi."
          );
        }

        const mimeType =
          blob.type && blob.type.startsWith("image/")
            ? blob.type
            : "image/jpeg";
        const fileName = `scan-ktp-${sideLabel}-${Date.now()}.jpg`;

        // Pastikan indikator header langsung hijau bila scan berhasil
        setStatus("connected");
        return new File([blob], fileName, { type: mimeType });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          throw new Error(
            "Waktu pemindaian habis. Pastikan printer dalam keadaan siap dan tidak sedang macet, lalu coba lagi."
          );
        }
        if (err instanceof TypeError) {
          setStatus("disconnected");
          throw new Error(
            `Tidak dapat terhubung ke jembatan scanner (${targetUrl}). Pastikan printer sudah menyala dan Anda sudah membuka file JALANKAN-SCANNER.bat di komputer ini.`
          );
        }
        if (err instanceof Error) {
          throw err;
        }
        throw new Error(
          "Gagal memindai dari printer. Pastikan printer menyala dan JALANKAN-SCANNER.bat sudah dijalankan."
        );
      } finally {
        window.clearTimeout(timeoutId);
      }
    },
    [settings.bridgeUrl, settings.dpi]
  );

  return {
    settings,
    status,
    scannerName,
    checkStatus,
    updateSettings,
    scanFromPrinter,
  };
}
