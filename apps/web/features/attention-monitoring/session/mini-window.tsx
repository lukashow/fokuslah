'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PillButton } from '@/components/design';

type Props = {
  timerDisplay: string;
  statusChips: { label: string; ok: boolean }[];
  onClose?: () => void;
};

type DocumentPipApi = {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
};

function supportsDocumentPiP(): boolean {
  return typeof window !== 'undefined' && 'documentPictureInPicture' in window;
}

export function MiniWindowButton({ timerDisplay, statusChips, onClose }: Props) {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const openPiP = useCallback(async () => {
    if (!supportsDocumentPiP()) return;
    const api = (window as unknown as { documentPictureInPicture: DocumentPipApi })
      .documentPictureInPicture;

    const pip = await api.requestWindow({ width: 320, height: 180 });

    for (const sheet of document.styleSheets) {
      try {
        if (sheet.href) {
          const link = pip.document.createElement('link');
          link.rel = 'stylesheet';
          link.href = sheet.href;
          pip.document.head.appendChild(link);
        }
      } catch {
        // cross-origin stylesheet, skip
      }
    }

    const style = pip.document.createElement('style');
    style.textContent = `
      body { margin: 0; padding: 8px; font-family: system-ui, sans-serif; background: #111; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; gap: 8px; }
      .timer { font-size: 2.5rem; font-weight: 700; font-variant-numeric: tabular-nums; }
      .chips { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
      .chip { padding: 2px 8px; border-radius: 9999px; font-size: 0.75rem; font-weight: 500; }
      .chip-ok { background: #065f46; color: #6ee7b7; }
      .chip-warn { background: #7f1d1d; color: #fca5a5; }
    `;
    pip.document.head.appendChild(style);

    setPipWindow(pip);
    pip.addEventListener('pagehide', () => {
      setPipWindow(null);
      onClose?.();
    });
  }, [onClose]);

  useEffect(() => {
    if (!pipWindow || !containerRef.current) return;
    const content = containerRef.current.cloneNode(true) as HTMLElement;
    pipWindow.document.body.innerHTML = '';
    pipWindow.document.body.appendChild(content);
  });

  const closePiP = useCallback(() => {
    pipWindow?.close();
    setPipWindow(null);
  }, [pipWindow]);

  if (!supportsDocumentPiP()) return null;

  return (
    <>
      <div ref={containerRef} style={{ display: pipWindow ? 'none' : 'none' }}>
        <div className="timer">{timerDisplay}</div>
        <div className="chips">
          {statusChips.map((c) => (
            <span key={c.label} className={`chip ${c.ok ? 'chip-ok' : 'chip-warn'}`}>
              {c.label} {c.ok ? '✓' : '!'}
            </span>
          ))}
        </div>
      </div>
      {pipWindow ? (
        <PillButton variant="outline" onClick={closePiP}>
          Close mini window
        </PillButton>
      ) : (
        <PillButton variant="outline" onClick={() => void openPiP()}>
          Mini window
        </PillButton>
      )}
    </>
  );
}
