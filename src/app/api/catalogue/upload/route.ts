import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok } from "@/lib/http";
import { getRepo } from "@/lib/repo-index";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export async function POST(request: Request) {
  const gate = await requireCatalogueApi(request, "catalogue.product.write", { write: true });
  if (!gate.ok) return gate.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return fail(request, 400, "INVALID_FORM", "Expected multipart/form-data with an image file.");
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return fail(request, 400, "MISSING_FILE", "Choose an image file to upload.");
  }

  const ext = ALLOWED_MIME[file.type.toLowerCase()];
  if (!ext) {
    return fail(request, 415, "UNSUPPORTED_MEDIA_TYPE", "Only JPG, PNG, WebP, or AVIF images are allowed.");
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return fail(request, 413, "FILE_TOO_LARGE", "Image must be between 1 byte and 5 MB.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const safeName = `cat-${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
  const uploadDir = path.join(process.cwd(), "public", "uploads", "catalogue");
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, safeName), bytes);

  const url = `/api/catalogue/media/${safeName}`;
  const repo = await getRepo();
  await repo.audit({
    actorType: "staff",
    actorId: gate.staff.id,
    action: "catalogue.media.uploaded",
    entityType: "CATALOGUE_MEDIA",
    entityId: safeName,
    after: { url, originalName: file.name, size: file.size, contentType: file.type },
  });

  return ok({ url, filename: safeName, size: file.size, contentType: file.type }, { status: 201 });
}
