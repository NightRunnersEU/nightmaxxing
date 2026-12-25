/** Saving a finished PNG. Apart from the exporter, whose inlined fonts only load when drawing. */

/** Whether saving goes through the iOS share sheet, the only way into Photos. */
function savesThroughShareSheet(): boolean {
  // iPadOS can identify as desktop Safari even though downloads still go to Files.
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

async function saveImage(file: File): Promise<void> {
  if (savesThroughShareSheet()) {
    // Share only the PNG so the iOS share sheet offers Save Image.
    const data = { files: [file] };
    try {
      if (navigator.share && navigator.canShare?.(data)) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      // Respect cancellation. If sharing failed, fall back to the usual download.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export { saveImage, savesThroughShareSheet };
