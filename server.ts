import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: "12mb" }));

interface DetectKtpBody {
  imageBase64?: string;
  mimeType?: string;
}

interface GeminiDetectionPayload {
  found: boolean;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  rotationClockwise: number;
  reason?: string;
}

const VALID_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum dikonfigurasi pada server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

app.post("/api/detect-ktp", async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as DetectKtpBody;
    const rawBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
    const mimeType =
      typeof body.mimeType === "string" && VALID_MIME_TYPES.has(body.mimeType)
        ? body.mimeType
        : "image/jpeg";

    if (!rawBase64 || rawBase64.length < 100) {
      res.status(400).json({ error: "Data gambar tidak valid atau terlalu kecil." });
      return;
    }

    const ai = getGeminiClient();

    const promptText =
      "Kamu adalah sistem visi komputer presisi tinggi untuk mesin fotocopy. " +
      "Temukan kotak batas (bounding box) kartu identitas (seperti e-KTP Indonesia, SIM, atau kartu seukuran 85.6mm x 54mm) " +
      "di dalam gambar hasil scan/foto ini. " +
      "Berikan koordinat ternormalisasi dalam skala 0 hingga 1000 (ymin, xmin, ymax, xmax) yang pas mengelilingi tepi fisik kartu secara ketat tanpa menyertakan latar belakang putih scanner. " +
      "Tentukan juga sudut rotasi searah jarum jam (rotationClockwise: 0, 90, 180, atau 270) yang diperlukan agar kartu berada pada posisi horizontal (landscape) dan tegak terbaca normal. " +
      "Jika kartu sudah landscape dan tegak, isi rotationClockwise = 0. Jika kartu berdiri vertikal (portrait), pilih 90 atau 270 agar teks menjadi tegak horizontal.";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: rawBase64,
            },
          },
          { text: promptText },
        ],
      },
      config: {
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            found: {
              type: Type.BOOLEAN,
              description: "True jika kartu KTP/identitas ditemukan pada gambar.",
            },
            ymin: {
              type: Type.INTEGER,
              description: "Batas atas kotak kartu (0-1000).",
            },
            xmin: {
              type: Type.INTEGER,
              description: "Batas kiri kotak kartu (0-1000).",
            },
            ymax: {
              type: Type.INTEGER,
              description: "Batas bawah kotak kartu (0-1000).",
            },
            xmax: {
              type: Type.INTEGER,
              description: "Batas kanan kotak kartu (0-1000).",
            },
            rotationClockwise: {
              type: Type.INTEGER,
              description: "Derajat putar searah jarum jam agar landscape tegak: 0, 90, 180, atau 270.",
            },
            reason: {
              type: Type.STRING,
              description: "Penjelasan singkat hasil deteksi dalam Bahasa Indonesia.",
            },
          },
          required: ["found", "ymin", "xmin", "ymax", "xmax", "rotationClockwise"],
        },
      },
    });

    const text = (response.text ?? "").trim();
    if (!text) {
      res.status(502).json({ error: "AI tidak mengembalikan koordinat deteksi." });
      return;
    }

    const parsed = JSON.parse(text) as GeminiDetectionPayload;
    if (!parsed.found) {
      res.status(422).json({
        error: parsed.reason || "Kartu KTP tidak terdeteksi jelas pada gambar. Silakan gunakan Crop Manual.",
      });
      return;
    }

    const clampCoord = (val: number) => Math.max(0, Math.min(1000, Math.round(Number(val) || 0)));
    const ymin = clampCoord(parsed.ymin);
    const xmin = clampCoord(parsed.xmin);
    const ymax = clampCoord(parsed.ymax);
    const xmax = clampCoord(parsed.xmax);

    if (xmax - xmin < 20 || ymax - ymin < 20) {
      res.status(422).json({
        error: "Area kartu yang terdeteksi terlalu kecil. Silakan sesuaikan lewat Crop Manual.",
      });
      return;
    }

    const allowedRotations = [0, 90, 180, 270];
    const rotationClockwise = allowedRotations.includes(Number(parsed.rotationClockwise))
      ? Number(parsed.rotationClockwise)
      : 0;

    res.json({
      found: true,
      box: { ymin, xmin, ymax, xmax },
      rotationClockwise,
      reason: parsed.reason ?? "Kartu berhasil dideteksi oleh AI.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan pada server deteksi AI.";
    console.error("[/api/detect-ktp] Error:", err);
    res.status(500).json({
      error: `Deteksi AI gagal: ${message}`,
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*splat", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cetak KTP Cepat berjalan di http://localhost:${PORT}`);
  });
}

startServer();
