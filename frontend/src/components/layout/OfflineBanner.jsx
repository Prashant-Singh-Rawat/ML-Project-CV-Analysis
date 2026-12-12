import React, { useEffect, useState } from 'react';
import { FiWifiOff } from 'react-icons/fi';

export default function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-500 text-[#101114] text-xs font-semibold px-4 py-2 flex items-center justify-center gap-2 z-50 relative"
    >
      <FiWifiOff size={14} aria-hidden="true" />
      <span>You appear to be offline. Local previews work, while AI backend analysis requires a connection.</span>
    </div>
  );
}
