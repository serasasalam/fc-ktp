import type { CropState, FilterSettings, Rotation90 } from "../types";
import { KTP_ASPECT_RATIO } from "./printLayout";

/** 300 DPI equivalent untuk ukuran asli e-KTP 85.6mm x 54.0mm */
export const OUTPUT_WIDTH_PX = 1011;
export const OUTPUT_HEIGHT_PX = 638;

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat file gambar."));
    img.src = src;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Format file tidak dapat dibaca."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });
}

/**
 * Mengembalikan dimensi gambar setelah rotasi kelipatan 90 derajat.
 */
export function getRotatedDimensions(
  origW: number,
  origH: number,
  rotation90: Rotation90
): { width: number; height: number } {
  if (rotation90 === 90 || rotation90 === 270) {
    return { width: origH, height: origW };
  }
  return { width: origW, height: origH };
}

/**
 * Memetakan kotak ternormalisasi [x, y, width, height] dari gambar asli (0°)
 * ke koordinat gambar yang sudah diputar searah jarum jam sebesar rotation90.
 */
export function mapBoxToRotated(
  box: { x: number; y: number; width: number; height: number },
  rotation90: Rotation90
): { x: number; y: number; width: number; height: number } {
  const { x, y, width, height } = box;
  const x2 = x + width;
  const y2 = y + height;

  if (rotation90 === 90) {
    return {
      x: 1 - y2,
      y: x,
      width: height,
      height: width,
    };
  }
  if (rotation90 === 180) {
    return {
      x: 1 - x2,
      y: 1 - y2,
      width,
      height,
    };
  }
  if (rotation90 === 270) {
    return {
      x: y,
      y: 1 - x2,
      width: height,
      height: width,
    };
  }
  return { x, y, width, height };
}

/**
 * Menyesuaikan kotak crop ternormalisasi agar tepat mengikuti rasio standar e-KTP (85.6 : 54)
 * dalam ruang piksel gambar (workW x workH), tanpa keluar dari batas kanvas.
 */
export function fitCropToKtpRatio(
  raw: { x: number; y: number; width: number; height: number },
  workW: number,
  workH: number
): { x: number; y: number; width: number; height: number } {
  let pxW = Math.max(20, raw.width * workW);
  let pxH = Math.max(20, raw.height * workH);
  const cx = (raw.x + raw.width / 2) * workW;
  const cy = (raw.y + raw.height / 2) * workH;

  const currentRatio = pxW / pxH;
  if (currentRatio < KTP_ASPECT_RATIO) {
    // Kotak terlalu sempit -> lebarkan sesuai rasio KTP
    const expandedW = pxH * KTP_ASPECT_RATIO;
    if (expandedW <= workW) {
      pxW = expandedW;
    } else {
      pxW = workW;
      pxH = pxW / KTP_ASPECT_RATIO;
    }
  } else {
    // Kotak terlalu tinggi/lebar -> sesuaikan tinggi agar mencakup kartu penuh
    const expandedH = pxW / KTP_ASPECT_RATIO;
    if (expandedH <= workH) {
      pxH = expandedH;
    } else {
      pxH = workH;
      pxW = pxH * KTP_ASPECT_RATIO;
    }
  }

  // Clamp jika masih melebihi dimensi kanvas
  if (pxW > workW) {
    pxW = workW;
    pxH = pxW / KTP_ASPECT_RATIO;
  }
  if (pxH > workH) {
    pxH = workH;
    pxW = pxH * KTP_ASPECT_RATIO;
  }

  let pxX = cx - pxW / 2;
  let pxY = cy - pxH / 2;
  pxX = Math.max(0, Math.min(workW - pxW, pxX));
  pxY = Math.max(0, Math.min(workH - pxH, pxY));

  return {
    x: pxX / workW,
    y: pxY / workH,
    width: pxW / workW,
    height: pxH / workH,
  };
}

/**
 * Menggambar gambar asli ke kanvas yang sudah diputar kelipatan 90 derajat.
 */
export function createRotatedCanvas(
  img: HTMLImageElement,
  rotation90: Rotation90,
  maxDimension?: number
): HTMLCanvasElement {
  const { width: fullW, height: fullH } = getRotatedDimensions(
    img.naturalWidth,
    img.naturalHeight,
    rotation90
  );

  let scale = 1;
  if (maxDimension && Math.max(fullW, fullH) > maxDimension) {
    scale = maxDimension / Math.max(fullW, fullH);
  }

  const outW = Math.max(1, Math.round(fullW * scale));
  const outH = Math.max(1, Math.round(fullH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rotation90 * Math.PI) / 180);

  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  return canvas;
}

/**
 * Deteksi Otomatis KTP berbasis HTML5 Canvas:
 * Menganalisis latar belakang putih/terang scanner flatbed A4, menemukan komponen
 * non-putih terbesar (mengabaikan bayangan garis tipis di tepi kaca scanner),
 * otomatis memutar 90° jika terdeteksi vertikal (portrait), dan menyesuaikan rasio 85.6:54.
 */
export function autoDetectKtpCanvas(img: HTMLImageElement): {
  crop: CropState;
  note: string;
} {
  const maxDim = 280;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(16, Math.round(img.naturalWidth * scale));
  const h = Math.max(16, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      crop: {
        ...fitCropToKtpRatio({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 }, img.naturalWidth, img.naturalHeight),
        rotation90: 0,
        fineAngle: 0,
      },
      note: "Crop standar otomatis diterapkan.",
    };
  }

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // 1. Estimasi warna latar belakang dari sampel piksel di tepi (skip 3px terluar agar aman dari garis tutup scanner)
  const borderSamplesR: number[] = [];
  const borderSamplesG: number[] = [];
  const borderSamplesB: number[] = [];
  const inset = Math.min(4, Math.floor(Math.min(w, h) * 0.02));

  const samplePixel = (px: number, py: number) => {
    const idx = (py * w + px) * 4;
    borderSamplesR.push(data[idx]);
    borderSamplesG.push(data[idx + 1]);
    borderSamplesB.push(data[idx + 2]);
  };

  for (let x = inset; x < w - inset; x += 2) {
    samplePixel(x, inset);
    samplePixel(x, h - 1 - inset);
  }
  for (let y = inset; y < h - inset; y += 2) {
    samplePixel(inset, y);
    samplePixel(w - 1 - inset, y);
  }

  const median = (arr: number[]) => {
    if (arr.length === 0) return 245;
    const sorted = [...arr].sort((a, b) => a - b);
    // Ambil persentil ke-75 agar latar putih tetap dominan meski KTP mepet ke tepi
    return sorted[Math.floor(sorted.length * 0.75)];
  };

  const bgR = median(borderSamplesR);
  const bgG = median(borderSamplesG);
  const bgB = median(borderSamplesB);
  const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

  // Jika latar belakang bukan terang/putih (misal foto KTP full frame gelap), langsung fit penuh
  if (bgLum < 155) {
    const isPortrait = img.naturalHeight > img.naturalWidth * 1.15;
    const rot: Rotation90 = isPortrait ? 90 : 0;
    const dims = getRotatedDimensions(img.naturalWidth, img.naturalHeight, rot);
    const fitted = fitCropToKtpRatio({ x: 0.02, y: 0.02, width: 0.96, height: 0.96 }, dims.width, dims.height);
    return {
      crop: { ...fitted, rotation90: rot, fineAngle: 0 },
      note: isPortrait
        ? "Foto penuh terdeteksi vertikal dan diputar otomatis 90°."
        : "Foto KTP langsung disesuaikan ke rasio 85,6 × 54 mm.",
    };
  }

  // 2. Buat mask foreground (piksel yang berbeda cukup jauh dari warna kertas/tutup scanner)
  const mask = new Uint8Array(w * h);
  const edgeMarginX = Math.max(1, Math.floor(w * 0.01));
  const edgeMarginY = Math.max(1, Math.floor(h * 0.01));

  for (let y = edgeMarginY; y < h - edgeMarginY; y++) {
    for (let x = edgeMarginX; x < w - edgeMarginX; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxCh = Math.max(r, g, b);
      const minCh = Math.min(r, g, b);
      const saturationDiff = maxCh - minCh;

      // KTP punya warna kebiruan/foto/teks hitam yang jelas beda dari putih scanner
      if (dist > 34 || lum < bgLum - 26 || (saturationDiff > 24 && lum < 238)) {
        mask[y * w + x] = 1;
      }
    }
  }

  // 3. Dilasi + erosi ringan (morphological closing 3x3) untuk menyatukan area teks & foto dalam satu kartu
  const dilated = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let any = 0;
      for (let dy = -1; dy <= 1 && !any; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (mask[(y + dy) * w + (x + dx)]) {
            any = 1;
            break;
          }
        }
      }
      dilated[y * w + x] = any;
    }
  }

  // 4. Connected components untuk mencari kotak kartu KTP terbesar
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const totalPixels = w * h;

  let bestBox: { minX: number; minY: number; maxX: number; maxY: number; area: number } | null = null;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const startIdx = y * w + x;
      if (!dilated[startIdx] || visited[startIdx]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % w;
        const cy = (curr - cx) / w;
        count++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [curr - 1, curr + 1, curr - w, curr + w];
        for (let k = 0; k < 4; k++) {
          const nIdx = neighbors[k];
          if (nIdx >= 0 && nIdx < totalPixels && dilated[nIdx] && !visited[nIdx]) {
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }

      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      const boxArea = boxW * boxH;
      const areaRatio = boxArea / totalPixels;
      const aspect = Math.max(boxW / boxH, boxH / boxW);
      const fillDensity = count / boxArea;

      // Abaikan debu kecil (< 2.2% luas) atau garis bayangan tipis (aspect > 4.5 atau terlalu kosong)
      if (areaRatio < 0.022 || aspect > 4.2 || fillDensity < 0.25) {
        continue;
      }

      if (!bestBox || boxArea > bestBox.area) {
        bestBox = { minX, minY, maxX, maxY, area: boxArea };
      }
    }
  }

  if (!bestBox) {
    const isPortrait = img.naturalHeight > img.naturalWidth * 1.15;
    const rot: Rotation90 = isPortrait ? 90 : 0;
    const dims = getRotatedDimensions(img.naturalWidth, img.naturalHeight, rot);
    const fitted = fitCropToKtpRatio({ x: 0.04, y: 0.04, width: 0.92, height: 0.92 }, dims.width, dims.height);
    return {
      crop: { ...fitted, rotation90: rot, fineAngle: 0 },
      note: "Batas kartu belum kontras, gunakan Deteksi Cerdas AI atau Crop Manual.",
    };
  }

  // Konversi kembali ke koordinat ternormalisasi [0..1] dengan sedikit padding 0.6%
  const padX = Math.max(1, (bestBox.maxX - bestBox.minX) * 0.01);
  const padY = Math.max(1, (bestBox.maxY - bestBox.minY) * 0.01);

  const normX = Math.max(0, (bestBox.minX - padX) / w);
  const normY = Math.max(0, (bestBox.minY - padY) / h);
  const normX2 = Math.min(1, (bestBox.maxX + padX) / w);
  const normY2 = Math.min(1, (bestBox.maxY + padY) / h);

  const rawNorm = {
    x: normX,
    y: normY,
    width: Math.max(0.05, normX2 - normX),
    height: Math.max(0.05, normY2 - normY),
  };

  // Cek orientasi kartu sebenarnya dalam piksel gambar asli
  const realBoxW = rawNorm.width * img.naturalWidth;
  const realBoxH = rawNorm.height * img.naturalHeight;
  const isVertical = realBoxH > realBoxW * 1.12;
  const rotation90: Rotation90 = isVertical ? 90 : 0;

  const mapped = mapBoxToRotated(rawNorm, rotation90);
  const rotatedDims = getRotatedDimensions(img.naturalWidth, img.naturalHeight, rotation90);
  const fitted = fitCropToKtpRatio(mapped, rotatedDims.width, rotatedDims.height);

  return {
    crop: {
      ...fitted,
      rotation90,
      fineAngle: 0,
    },
    note: isVertical
      ? "KTP terdeteksi otomatis (vertikal -> diputar 90° ke horizontal)."
      : "KTP terdeteksi otomatis dan dipotong pas rasio 85,6 × 54 mm.",
  };
}

/**
 * Memanggil endpoint server /api/detect-ktp (Gemini Vision) untuk Deteksi Cerdas AI.
 */
export async function detectKtpWithGeminiAI(img: HTMLImageElement): Promise<{
  crop: CropState;
  note: string;
}> {
  // Perkecil gambar maks 1024px JPEG agar pengiriman ke AI cepat & hemat bandwidth
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(64, Math.round(img.naturalWidth * scale));
  const h = Math.max(64, Math.round(img.naturalHeight * scale));

  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = w;
  tempCanvas.height = h;
  const ctx = tempCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("Kanvas tidak tersedia untuk menyiapkan gambar.");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const dataUrl = tempCanvas.toDataURL("image/jpeg", 0.85);
  const imageBase64 = dataUrl.split(",")[1];

  const response = await fetch("/api/detect-ktp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      imageBase64,
      mimeType: "image/jpeg",
    }),
  });

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(
      "Deteksi Cerdas AI memerlukan server backend aktif. Pada hosting statis (seperti GitHub Pages), silakan gunakan Auto-Crop lokal atau Crop Manual."
    );
  }

  const payload = (await response.json()) as {
    found?: boolean;
    box?: { ymin: number; xmin: number; ymax: number; xmax: number };
    rotationClockwise?: Rotation90;
    reason?: string;
    error?: string;
  };

  if (!response.ok || !payload.found || !payload.box) {
    throw new Error(payload.error || "Deteksi Cerdas AI tidak menemukan kartu KTP.");
  }

  const { ymin, xmin, ymax, xmax } = payload.box;
  const rawNorm = {
    x: xmin / 1000,
    y: ymin / 1000,
    width: Math.max(0.03, (xmax - xmin) / 1000),
    height: Math.max(0.03, (ymax - ymin) / 1000),
  };

  let rot: Rotation90 = payload.rotationClockwise ?? 0;
  // Pengaman tambahan: jika setelah rotasi dari AI kotak masih vertikal, paksa landscape
  const mappedCheck = mapBoxToRotated(rawNorm, rot);
  const dimsCheck = getRotatedDimensions(img.naturalWidth, img.naturalHeight, rot);
  if (mappedCheck.height * dimsCheck.height > mappedCheck.width * dimsCheck.width * 1.15) {
    rot = ((rot + 90) % 360) as Rotation90;
  }

  const mapped = mapBoxToRotated(rawNorm, rot);
  const rotatedDims = getRotatedDimensions(img.naturalWidth, img.naturalHeight, rot);
  const fitted = fitCropToKtpRatio(mapped, rotatedDims.width, rotatedDims.height);

  return {
    crop: {
      ...fitted,
      rotation90: rot,
      fineAngle: 0,
    },
    note:
      rot !== 0
        ? `Deteksi Cerdas AI berhasil (diputar otomatis ${rot}°).`
        : "Deteksi Cerdas AI berhasil memotong tepi kartu secara presisi.",
  };
}

/**
 * Merender gambar KTP final beresolusi 300 DPI (1011 x 638 px) dengan crop, rotasi 90°,
 * rotasi halus (-5° s/d +5°), serta filter Fotocopy Hitam-Putih Tajam / Warna Asli,
 * Kecerahan, dan Kontras langsung ke dalam piksel agar hasil cetak 100% identik di semua printer.
 */
export async function renderProcessedKtp(
  originalUrl: string,
  crop: CropState,
  filters: FilterSettings
): Promise<string> {
  const img = await loadImageElement(originalUrl);
  const rotatedCanvas = createRotatedCanvas(img, crop.rotation90);
  const workW = rotatedCanvas.width;
  const workH = rotatedCanvas.height;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = OUTPUT_WIDTH_PX;
  outCanvas.height = OUTPUT_HEIGHT_PX;
  const ctx = outCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return originalUrl;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, OUTPUT_WIDTH_PX, OUTPUT_HEIGHT_PX);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const srcX = crop.x * workW;
  const srcY = crop.y * workH;
  const srcW = Math.max(1, crop.width * workW);
  const srcH = Math.max(1, crop.height * workH);

  if (Math.abs(crop.fineAngle) < 0.05) {
    ctx.drawImage(
      rotatedCanvas,
      srcX,
      srcY,
      srcW,
      srcH,
      0,
      0,
      OUTPUT_WIDTH_PX,
      OUTPUT_HEIGHT_PX
    );
  } else {
    // Rotasi halus berpusat pada titik tengah kotak crop
    const cx = srcX + srcW / 2;
    const cy = srcY + srcH / 2;
    const scaleX = OUTPUT_WIDTH_PX / srcW;
    const scaleY = OUTPUT_HEIGHT_PX / srcH;

    ctx.save();
    ctx.translate(OUTPUT_WIDTH_PX / 2, OUTPUT_HEIGHT_PX / 2);
    ctx.rotate((crop.fineAngle * Math.PI) / 180);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(rotatedCanvas, -cx, -cy);
    ctx.restore();
  }

  // Terapkan filter Kualitas Fotocopy ke ImageData
  const needsPixelPass =
    filters.mode === "bw" || filters.brightness !== 0 || filters.contrast !== 0;

  if (needsPixelPass) {
    const imgData = ctx.getImageData(0, 0, OUTPUT_WIDTH_PX, OUTPUT_HEIGHT_PX);
    const d = imgData.data;

    // Faktor kecerahan & kontras pengguna
    const brightnessDelta = filters.brightness * 2.1;
    const userContrast = (100 + filters.contrast * 1.45) / 100;

    if (filters.mode === "bw") {
      // Mode Hitam-Putih Fotocopy Tajam:
      // Menjernihkan latar biru e-KTP menjadi putih bersih sementara teks NIK tetap pekat
      const photocopyContrast = 1.32 * userContrast;
      const photocopyLift = 16 + brightnessDelta;

      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let v = (lum - 128) * photocopyContrast + 128 + photocopyLift;
        // Soft S-curve highlight cleaning agar latar tipis jadi putih bersih seperti mesin fotocopy
        if (v > 218) {
          v = 218 + (v - 218) * 1.65;
        }
        v = v < 0 ? 0 : v > 255 ? 255 : v;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
    } else {
      for (let i = 0; i < d.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          let v = (d[i + c] - 128) * userContrast + 128 + brightnessDelta;
          d[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  return outCanvas.toDataURL("image/png");
}

/**
 * Membuat gambar contoh hasil scan flatbed A4 (dengan kartu contoh fiktif di sudut kiri atas)
 * agar operator dapat mencoba fitur Auto-Detect, Auto-Rotate 90°, Auto-Crop, dan Mirroring
 * secara langsung tanpa harus mengunggah dokumen asli pribadi.
 */
export function generateSampleFlatbedScan(side: "front" | "back"): string {
  // Rasio kertas A4 (700 x 990) dengan latar belakang putih tutup scanner flatbed
  const a4W = 1050;
  const a4H = 1485;
  const canvas = document.createElement("canvas");
  canvas.width = a4W;
  canvas.height = a4H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Latar belakang putih sedikit hangat khas kaca scanner A4
  ctx.fillStyle = "#f9fafb";
  ctx.fillRect(0, 0, a4W, a4H);

  // Bayangan super tipis di pinggir kaca scanner
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, a4W - 4, a4H - 4);

  // Untuk sisi depan, taruh kartu secara VERTIKAL (portrait) di sudut kiri atas
  // supaya operator bisa langsung melihat auto-rotate 90° + auto-crop bekerja!
  const cardW = 428; // proporsional 85.6mm pada 1050px lebar A4 (5 px/mm)
  const cardH = 270; // proporsional 54.0mm pada 1485px tinggi A4 (5 px/mm)

  ctx.save();
  if (side === "front") {
    // Letakkan vertikal di sudut kiri atas A4 (sering terjadi saat operator menaruh KTP di kaca scanner)
    ctx.translate(215, 290);
    ctx.rotate(-Math.PI / 2);
  } else {
    // Sisi belakang horizontal di sudut kiri atas
    ctx.translate(295, 220);
  }

  // Bayangan lembut kartu di kaca scanner
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 3;

  // Badan kartu e-KTP contoh (gradien biru muda khas kartu identitas)
  const grad = ctx.createLinearGradient(-cardW / 2, -cardH / 2, cardW / 2, cardH / 2);
  grad.addColorStop(0, "#cfe8f7");
  grad.addColorStop(0.5, "#bae0f5");
  grad.addColorStop(1, "#a5d5f2");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 14);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#64a7d1";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (side === "front") {
    // Header kartu contoh
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("CONTOH KARTU IDENTITAS (SIMULASI)", 0, -cardH / 2 + 28);
    ctx.font = "bold 12px sans-serif";
    ctx.fillText("BUKAN DOKUMEN RESMI", 0, -cardH / 2 + 46);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-cardW / 2 + 16, -cardH / 2 + 56);
    ctx.lineTo(cardW / 2 - 16, -cardH / 2 + 56);
    ctx.stroke();

    // Teks simulasi kiri
    ctx.textAlign = "left";
    ctx.font = "bold 16px monospace";
    ctx.fillText("NIK : 0000000000000001", -cardW / 2 + 20, -cardH / 2 + 80);

    ctx.font = "600 11px sans-serif";
    const rows = [
      ["Nama", ": BUDI SANTOSO (CONTOH)"],
      ["Tempat/Tgl Lahir", ": JAKARTA, 17-08-1990"],
      ["Jenis Kelamin", ": LAKI-LAKI"],
      ["Alamat", ": JL. MERDEKA NO. 10"],
      ["RT/RW", ": 001 / 002"],
      ["Kel/Desa", ": GAMBIR"],
      ["Kecamatan", ": GAMBIR"],
      ["Berlaku Hingga", ": SEUMUR HIDUP"],
    ];
    rows.forEach(([label, val], idx) => {
      const yPos = -cardH / 2 + 104 + idx * 19;
      ctx.fillStyle = "#1e293b";
      ctx.fillText(label, -cardW / 2 + 20, yPos);
      ctx.fillText(val, -cardW / 2 + 124, yPos);
    });

    // Kotak pasfoto merah di sebelah kanan
    const photoX = cardW / 2 - 114;
    const photoY = -cardH / 2 + 72;
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(photoX, photoY, 92, 114);
    // Siluet wajah sederhana
    ctx.fillStyle = "#f1f5f9";
    ctx.beginPath();
    ctx.arc(photoX + 46, photoY + 42, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(photoX + 46, photoY + 114, 34, Math.PI, 0);
    ctx.fill();

    // Area tanda tangan kanan bawah
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.font = "10px sans-serif";
    ctx.fillText("CONTOH SCAN", photoX + 46, photoY + 132);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(photoX + 18, photoY + 154);
    ctx.bezierCurveTo(photoX + 35, photoY + 138, photoX + 55, photoY + 168, photoX + 76, photoY + 144);
    ctx.stroke();
  } else {
    // Sisi Belakang kartu contoh (Pola latar + lambang + keterangan)
    ctx.fillStyle = "#1e3a5f";
    ctx.textAlign = "center";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("SISI BELAKANG — CONTOH SIMULASI", 0, -40);

    // Garis pola geometris
    ctx.strokeStyle = "rgba(30, 58, 95, 0.25)";
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 12, 48 + Math.abs(i) * 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Barcode / strip bawah simulasi
    ctx.fillStyle = "#0f172a";
    ctx.font = "600 12px monospace";
    ctx.fillText("UJI PRESISI BOLAK-BALIK (85.6 x 54.0 mm)", 0, 14);
    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#334155";
    ctx.fillText("Pastikan sisi ini jatuh tepat di belakang sisi depan", 0, 42);

    // Tanda panah orientasi atas
    ctx.fillStyle = "#1d4ed8";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText("▲ BAGIAN ATAS SISI BELAKANG ▲", 0, -cardH / 2 + 28);
  }

  ctx.restore();
  return canvas.toDataURL("image/jpeg", 0.92);
}

/** Crop penuh 100% untuk gambar yang sudah pas rasio 85.6:54 */
export const FULL_CARD_CROP: CropState = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
  rotation90: 0,
  fineAngle: 0,
};

/**
 * Menghasilkan gambar sisi belakang e-KTP bawaan (fallback Canvas 300 DPI, 1011 x 638 px,
 * tepat rasio 85.6 : 54) bernuansa biru muda dengan pola guilloche geometris khas belakang e-KTP Indonesia.
 */
export function generateDefaultEktpBackDataUrl(): string {
  const w = OUTPUT_WIDTH_PX;
  const h = OUTPUT_HEIGHT_PX;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // 1. Dasar gradien biru muda lembut khas sisi belakang e-KTP
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#d7eefb");
  bg.addColorStop(0.45, "#bfe3f7");
  bg.addColorStop(0.75, "#c9e8f9");
  bg.addColorStop(1, "#aed9f2");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 2. Cahaya radial halus di tengah kartu
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.52);
  rad.addColorStop(0, "rgba(255, 255, 255, 0.52)");
  rad.addColorStop(0.65, "rgba(255, 255, 255, 0.12)");
  rad.addColorStop(1, "rgba(56, 138, 196, 0.14)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // 3. Pola gelombang halus (guilloche waves) melintang horizontal
  ctx.save();
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 18; i++) {
    const baseY = 36 + i * 33;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(29, 107, 168, 0.14)" : "rgba(255, 255, 255, 0.35)";
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const wave =
        Math.sin((x / w) * Math.PI * 5 + i * 0.35) * 14 +
        Math.cos((x / w) * Math.PI * 3 - i * 0.2) * 6;
      if (x === 0) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 4. Rosette geometris melingkar di pusat (motif keamanan pola kartu)
  ctx.save();
  ctx.translate(w / 2, h / 2);
  for (let r = 68; r <= 238; r += 24) {
    ctx.strokeStyle = "rgba(24, 97, 156, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let deg = 0; deg <= 360; deg += 2) {
      const a = (deg * Math.PI) / 180;
      const mod = r + Math.sin(a * 16) * 8;
      const px = Math.cos(a) * mod * 1.15;
      const py = Math.sin(a) * mod * 0.88;
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Ornamen cincin tengah lembut
  ctx.strokeStyle = "rgba(20, 86, 142, 0.26)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 114, 0, Math.PI * 2);
  ctx.stroke();

  // Siluet bintang / perisai geometris di tengah pola
  ctx.fillStyle = "rgba(24, 97, 156, 0.15)";
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const radPt = i % 2 === 0 ? 78 : 44;
    const px = Math.cos(a) * radPt;
    const py = Math.sin(a) * radPt;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 5. Pola garis sudut & bingkai halus keamanan
  ctx.save();
  ctx.strokeStyle = "rgba(24, 97, 156, 0.28)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  // Strip ornamen kiri-kanan halus
  ctx.fillStyle = "rgba(29, 107, 168, 0.1)";
  ctx.fillRect(46, 52, 86, h - 104);
  ctx.fillRect(w - 132, 52, 86, h - 104);

  // Garis mikro vertikal pada strip samping
  ctx.strokeStyle = "rgba(29, 107, 168, 0.18)";
  ctx.lineWidth = 1;
  for (let x = 54; x <= 124; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.lineTo(x, h - 60);
    ctx.stroke();
  }
  for (let x = w - 124; x <= w - 54; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.lineTo(x, h - 60);
    ctx.stroke();
  }
  ctx.restore();

  return canvas.toDataURL("image/png");
}

/**
 * Menjalankan auto-detect + auto-rotate 90° + auto-crop 85.6:54 terhadap hasil scan
 * belakang e-KTP asli, lalu mengompresinya ke JPEG 300 DPI (1011 x 638) yang tajam
 * sekaligus ringan (~80-130 KB) agar aman disimpan permanen di localStorage.
 */
export async function autoCropForPermanentBackStorage(dataUrl: string): Promise<{
  croppedUrl: string;
  note: string;
}> {
  const img = await loadImageElement(dataUrl);
  const detected = autoDetectKtpCanvas(img);
  const rotatedCanvas = createRotatedCanvas(img, detected.crop.rotation90);
  const workW = rotatedCanvas.width;
  const workH = rotatedCanvas.height;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = OUTPUT_WIDTH_PX;
  outCanvas.height = OUTPUT_HEIGHT_PX;
  const ctx = outCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal memproses gambar sisi belakang.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, OUTPUT_WIDTH_PX, OUTPUT_HEIGHT_PX);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const srcX = detected.crop.x * workW;
  const srcY = detected.crop.y * workH;
  const srcW = Math.max(1, detected.crop.width * workW);
  const srcH = Math.max(1, detected.crop.height * workH);

  ctx.drawImage(
    rotatedCanvas,
    srcX,
    srcY,
    srcW,
    srcH,
    0,
    0,
    OUTPUT_WIDTH_PX,
    OUTPUT_HEIGHT_PX
  );

  return {
    croppedUrl: outCanvas.toDataURL("image/jpeg", 0.88),
    note: detected.note,
  };
}

