import { useEffect, useState, useRef } from "react";
import { decryptMetadata } from "../../../core/crypto/vaultCrypto";
import type { VaultDocument, DocumentVersionRow } from "../../../shared/types";
import { activeVault, toVersionDescriptor } from "../stores/vaultSession";
import { readVerified } from "../stores/downloads";
import { useVaultStore } from "../stores/useVaultStore";
import { useDownloadAuthStore } from "../stores/useDownloadAuthStore";
import DownloadAuthModal from "./DownloadAuthModal";
import { createPortal } from "react-dom";
async function drawPdf(data: ArrayBuffer, canvas: HTMLCanvasElement, signal: AbortSignal) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  signal.throwIfAborted();
  const task = pdf.getDocument({ data, maxImageSize: 12000000, useWasm: false, useWorkerFetch: false, disableFontFace: true });
  signal.addEventListener("abort", () => void task.destroy(), { once: true });
  try {
    const page = await (await task.promise).getPage(1);
    const initial = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2, 1200 / Math.max(initial.width, initial.height)) });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
  } finally {
    if (!signal.aborted) await task.destroy();
  }
}
export default function VersionViewer({ doc }: { doc: VaultDocument }) {
  const [info, set] = useState("");
  const [pending, ask] = useState<{ version: DocumentVersionRow; preview: boolean }>();
  const [busy, wait] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  async function run(version: DocumentVersionRow, preview: boolean) {
    if (!useDownloadAuthStore.getState().downloadSessionPassword) {
      ask({ version, preview });
      return;
    }
    ask(undefined);
    wait(true);
    set("");
    const controller = new AbortController();
    job.current = controller;
    const output = canvas.current!;
    output.width = 0;
    try {
      const { vaultKey, user, check } = activeVault();
      const m = await decryptMetadata(version.encrypted_metadata, vaultKey, {
        userId: user.id,
        documentId: doc.id,
        versionNumber: version.version_number,
      });
      check();
      controller.signal.throwIfAborted();
      const descriptor = toVersionDescriptor({
        ...doc,
        name: m.name,
        folder: m.folder,
        mimeType: m.mimeType,
        latestVersion: { ...version, file_size: m.size, sha256_hash: m.sha256 },
      })!;
      if (!preview) {
        if (!(await useVaultStore.getState().downloadAndDecrypt(descriptor, vaultKey))) throw Error();
        return;
      }
      if (m.size > 12 * 1024 * 1024) {
        set("Hasta 12 MiB en el visor. Usa Descargar.");
        return;
      }
      const data = await readVerified(descriptor, vaultKey);
      check();
      controller.signal.throwIfAborted();
      if (m.mimeType === "text/plain") set(new TextDecoder().decode(data.slice(0, 32000)));
      else if (["image/png", "image/jpeg", "image/webp"].includes(m.mimeType)) {
        const image = await createImageBitmap(new Blob([data], { type: m.mimeType }), { resizeWidth: 800 });
        try {
          if (image.height > 5000) throw Error();
          controller.signal.throwIfAborted();
          output.width = image.width;
          output.height = image.height;
          output.getContext("2d")!.drawImage(image, 0, 0);
        } finally {
          image.close();
        }
      } else if (m.mimeType === "application/pdf") {
        await drawPdf(data, output, controller.signal);
        set("Primera página");
      } else set("Formato sin vista previa.");
    } catch {
      set("No se pudo abrir la versión. Verifica la autorización y la integridad.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="panel">
      {doc.history?.map((v) => (
        <div key={v.id} className="tools">
          v{v.version_number}
          <button disabled={busy} onClick={() => run(v, true)}>
            Ver contenido
          </button>
          <button disabled={busy} onClick={() => run(v, false)}>
            Descargar v{v.version_number}
          </button>
        </div>
      ))}
      <canvas className="max-w-full" width={0} ref={canvas} />
      <pre className="whitespace-pre-wrap break-all">{busy ? "Verificando…" : info}</pre>
      {pending &&
        createPortal(
          <DownloadAuthModal open onClose={() => ask(undefined)} onAuthenticated={() => run(pending.version, pending.preview)} />,
          document.body,
        )}
    </div>
  );
}
