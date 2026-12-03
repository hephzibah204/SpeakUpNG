import { toPng } from 'html-to-image';

/**
 * Capture a DOM node as a PNG and either share it (native share sheet with
 * the image file, which covers WhatsApp/Instagram/etc. on mobile) or fall
 * back to downloading it. Used by the My Ballot card and the officials
 * score card — the two share surfaces built for Evote's viral loop.
 */

async function nodeToFile(node: HTMLElement, filename: string): Promise<File> {
  const dataUrl = await toPng(node, {
    pixelRatio: 2,
    cacheBust: true,
    // Wikimedia (candidate/official photos) and ui-avatars both serve
    // Access-Control-Allow-Origin: *, so canvas capture is not tainted.
    fetchRequestInit: { mode: 'cors' },
  });
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: 'image/png' });
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function downloadNodeAsPng(node: HTMLElement, filename: string): Promise<void> {
  const file = await nodeToFile(node, filename);
  downloadFile(file);
}

/** Returns 'shared' when the native share sheet handled it, else 'downloaded'. */
export async function shareNodeAsImage(
  node: HTMLElement,
  filename: string,
  shareText: string
): Promise<'shared' | 'downloaded'> {
  const file = await nodeToFile(node, filename);
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };
  if (nav.canShare && nav.share && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], text: shareText });
      return 'shared';
    } catch {
      // User dismissed the share sheet or it failed — do not force a
      // download on top of a deliberate dismissal.
      return 'shared';
    }
  }
  downloadFile(file);
  return 'downloaded';
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
