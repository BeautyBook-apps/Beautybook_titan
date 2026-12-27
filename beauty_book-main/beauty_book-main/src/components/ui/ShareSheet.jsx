import DetailShareSheet from "@/components/share/DetailShareSheet";

/**
 * ShareSheet — bottom sheet de partage natif/web
 * Props: open, onClose, title, text, url
 */
export default function ShareSheet({ open, onClose, title, text, url }) {
  if (!open) return null;
  return (
    <DetailShareSheet
      title={title}
      subtitle={text}
      eyebrow="BeautyBook · partage"
      url={url}
      onClose={onClose}
    />
  );
}
