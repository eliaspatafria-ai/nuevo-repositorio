import { useEffect } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseSlotProps {
  clientId?: string;
  slotId?: string;
}

export function AdSenseSlot({ clientId, slotId }: AdSenseSlotProps) {
  const isConfigured =
    Boolean(clientId && slotId) &&
    /^ca-pub-\\d+$/.test(clientId ?? '') &&
    /^\\d+$/.test(slotId ?? '');

  useEffect(() => {
    if (!isConfigured || !clientId) return;

    const scriptId = 'todostock-adsense-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
      document.head.appendChild(script);
    }

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ad blockers or an unavailable ad service must not interrupt inventory use.
    }
  }, [clientId, isConfigured, slotId]);

  if (!isConfigured) return null;

  return (
    <div className="mt-6 overflow-hidden rounded-xl border border-slate-200/70 bg-white/70 p-2 dark:border-slate-800 dark:bg-slate-900/50">
      <ins
        className="adsbygoogle"
        style={{ display: 'block', minHeight: 90 }}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
