function fileExtension(contentType = "image/png") {
  if (contentType.includes("jpeg") || contentType.includes("jpg")) return "jpg";
  if (contentType.includes("webp")) return "webp";
  return "png";
}

export async function saveGeneratedImage(imageUrl, filename = "beautybook-image.png") {
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error("Le téléchargement de l’image a échoué.");

  const blob = await response.blob();
  const extension = fileExtension(blob.type);
  const safeFilename = filename.replace(/\.[a-z0-9]+$/i, `.${extension}`);
  const file = typeof File !== "undefined"
    ? new File([blob], safeFilename, { type: blob.type || "image/png" })
    : null;

  if (file && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const canShareFile = typeof navigator.canShare !== "function" || navigator.canShare({ files: [file] });
    if (canShareFile) {
      await navigator.share({
        files: [file],
        title: "Image BeautyBook",
        text: "Image générée par BeautyBook",
      });
      return { destination: "gallery" };
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = safeFilename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return { destination: "downloads" };
}
