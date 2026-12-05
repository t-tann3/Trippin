import fs from "fs";
import path from "path";
import { get, put } from "@vercel/blob";

const file = path.join(process.cwd(), "data", "ledger.json");
const blobPath = "ledger.json";

function onVercel() {
  return process.env.VERCEL === "1";
}

export async function loadLedgerText(): Promise<string | null> {
  if (onVercel()) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      throw new Error("Add a Vercel Blob store so the trip ledger can be saved.");
    }
    const blob = await get(blobPath, { access: "private", useCache: false });
    if (!blob) return null;
    return new Response(blob.stream).text();
  }
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, "utf8");
}

export async function saveLedgerText(text: string) {
  if (onVercel()) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      throw new Error("Add a Vercel Blob store so the trip ledger can be saved.");
    }
    await put(blobPath, text, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
