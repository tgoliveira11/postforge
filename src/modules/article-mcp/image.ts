import sharp from "sharp";
import { assertAllowedUpload } from "@/modules/assets/assets.validation";
import { readUploadMaxFileSizeBytes } from "@/lib/env";

export async function cleanImage(filename: string, base64: string) {
  const bytes = Buffer.from(base64, "base64");
  // Reject markup before the decoder and re-encode raster data without EXIF or trailing data.
  const signature = bytes.subarray(0, 12).toString("hex");
  if (!/^(ffd8ff|89504e470d0a1a0a|47494638(?:37|39)61|52494646.{8}57454250)/.test(signature)) {
    throw new Error("Invalid raster image");
  }
  const image = sharp(bytes, { limitInputPixels: 16_000_000, animated: true, failOn: "warning" });
  const { format } = await image.metadata();
  const mimeType = assertAllowedUpload({
    mimeType: "image/" + format, originalFilename: filename, fileSizeBytes: bytes.length,
    maxFileSizeBytes: readUploadMaxFileSizeBytes(),
  });
  const buffer = await image.autoOrient().toBuffer();
  if (buffer.length > readUploadMaxFileSizeBytes()) throw new Error("Encoded image too large");
  return { buffer, mimeType };
}
