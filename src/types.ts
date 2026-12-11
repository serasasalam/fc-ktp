export type PrintMode = "single" | "duplex" | "side-by-side";

export type BackSourceMode = "default-ektp" | "manual-upload";

export type FilterMode = "bw" | "color";

export type Rotation90 = 0 | 90 | 180 | 270;

export interface CropState {
  /** Normalized 0..1 coordinates on the rotation90-oriented image */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 90-degree clockwise steps applied to original source image */
  rotation90: Rotation90;
  /** Fine straightening rotation in degrees (-5 to +5) */
  fineAngle: number;
}

export interface KtpImageAsset {
  /** Original uploaded/pasted image data URL */
  originalUrl: string;
  originalWidth: number;
  originalHeight: number;
  /** Current crop and orientation configuration */
  crop: CropState;
  /** High-res 300 DPI cropped + filtered PNG data URL ready for preview & print */
  processedUrl: string;
  /** How the current crop was produced */
  detectSource: "canvas" | "ai" | "manual";
  /** Short human-readable status message */
  detectNote: string;
}

export interface FilterSettings {
  mode: FilterMode;
  brightness: number; // -50 to +50
  contrast: number; // -50 to +50
}

export interface DuplexCalibration {
  offsetX: number; // -5.0 to +5.0 mm (step 0.5)
  offsetY: number; // -5.0 to +5.0 mm (step 0.5)
}

export interface SheetSlot {
  id: string;
  row: number;
  col: number;
  leftMm: number;
  topMm: number;
  side: "front" | "back";
  indexNumber: number;
}
