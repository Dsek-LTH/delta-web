import { fileHandler } from "@/files";
import sharp, { type ResizeOptions, type WebpOptions } from "sharp";
import { z } from "astro/zod";
import { getNameOfFile, prepareNameForFilesystem } from "@/files/utils";
import type { AuthContext } from "@/auth/authorize";
import { ImageUploadError } from "@/files/imageWarnings";

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 25_000_000;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const ALLOWED_IMAGE_FORMATS = new Set(["jpeg", "png", "webp"]);

export const compressImage = async (
  image: Buffer,
  options?: {
    resize?: ResizeOptions;
    webp?: WebpOptions;
  },
) =>
  await sharp(image, { limitInputPixels: MAX_IMAGE_PIXELS })
    // this is required to keep the image upright
    .rotate()
    .resize({
      fit: "cover",
      withoutEnlargement: true,
      ...options?.resize,
    })
    // save as webp
    .webp(options?.webp)
    .toBuffer();

export type CompressionOptions = Parameters<typeof compressImage>[1];

export const optionalImage = z.preprocess(
  (value) => (value instanceof File && value.size === 0 ? undefined : value),
  z
    .instanceof(File)
    .refine((f) => f.size > 0)
    .optional(),
);

export const profileImageCompression: CompressionOptions = {
  resize: {
    width: 800,
    height: 800,
    fit: "cover",
  },
  webp: {
    quality: 80,
  },
};

const LOGO_LIGHT_THRESHOLD = 0.65;

// Alpha-weighted luminance of the visible pixels: light marks need a dark
// plate and dark marks need a light one.
export const detectLogoPlate = async (
  image: File,
): Promise<"light" | "dark"> => {
  if (image.size > MAX_IMAGE_SIZE_BYTES) return "light";

  try {
    const buffer = Buffer.from(await image.arrayBuffer());
    const { data } = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS })
      .rotate()
      .resize({
        width: 64,
        height: 64,
        fit: "inside",
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let weightedLuminance = 0;
    let weight = 0;

    for (let index = 0; index < data.length; index += 4) {
      const alpha = data[index + 3] / 255;
      if (alpha <= 0.05) continue;

      const luminance =
        (0.2126 * data[index] +
          0.7152 * data[index + 1] +
          0.0722 * data[index + 2]) /
        255;
      weightedLuminance += luminance * alpha;
      weight += alpha;
    }

    if (weight === 0) return "light";
    return weightedLuminance / weight > LOGO_LIGHT_THRESHOLD ? "dark" : "light";
  } catch {
    return "light";
  }
};

export const uploadFile = async (
  context: AuthContext,
  file: File,
  prefix: string,
  bucket: string,
  name?: string,
  compressionOptions?: CompressionOptions | false, // false means no compression, undefined is default compression (for images only of course)
) => {
  let formattedName = prepareNameForFilesystem(
    name ?? getNameOfFile(file.name),
    file.name,
  );

  let dataToUpload: File | Uint8Array<ArrayBuffer> = file;
  if (compressionOptions !== false) {
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new ImageUploadError(
        "too-large",
        "The uploaded image must be smaller than 10 MB.",
      );
    }
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      throw new ImageUploadError(
        "unsupported",
        "The uploaded image must be a JPEG, PNG, or WebP file.",
      );
    }

    try {
      const imageBuffer = Buffer.from(await file.arrayBuffer());
      const metadata = await sharp(imageBuffer, {
        limitInputPixels: MAX_IMAGE_PIXELS,
      }).metadata();

      if (!metadata.format || !ALLOWED_IMAGE_FORMATS.has(metadata.format)) {
        throw new ImageUploadError(
          "unsupported",
          "The uploaded file is not a supported image.",
        );
      }

      dataToUpload = Uint8Array.from(
        await compressImage(imageBuffer, compressionOptions),
      );
      formattedName = prepareNameForFilesystem(
        name ?? getNameOfFile(file.name),
        file.name,
        "webp",
      );
    } catch (e) {
      if (e instanceof ImageUploadError) throw e;
      const errMsg = e instanceof Error ? e.message : String(e);
      throw new ImageUploadError(
        "unsupported",
        `Could not compress image: ${errMsg}`,
      );
    }
  }

  const filePath = `${prefix}/${formattedName}`;

  try {
    const putUrl = await fileHandler.getPresignedPutUrl(
      context,
      bucket,
      filePath,
      true,
    );
    const res = await fetch(putUrl, {
      method: "PUT",
      body: dataToUpload,
    });
    if (!res.ok) throw new Error(`Could not upload file: ${await res.text()}`);
    return `minio/${bucket}/${filePath}`;
  } catch (e) {
    console.error(e);
    const errMsg = e instanceof Error ? e.message : String(e);
    throw new ImageUploadError("unknown", `Could not upload file: ${errMsg}`);
  }
};
