import { useEffect, useState } from 'react';
import StickerFlood from '../ui/StickerFlood';

export default function CelebrationStickers() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 2800);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-[35%] overflow-hidden rounded-r-xl motion-reduce:hidden">
      <StickerFlood look="stickers" fill={0.19} size={0.24} />
    </div>
  );
}
