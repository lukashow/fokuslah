'use client';

import { useEffect, useState } from 'react';

/** A passive readiness check. Unsupported permission queries fail closed. */
export function useCameraPermissionGranted(): boolean {
  const [granted, setGranted] = useState(false);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!navigator.permissions || !media?.getUserMedia || !media.enumerateDevices) return;
    let disposed = false;
    let status: PermissionStatus | undefined;
    let revision = 0;
    const update = () => {
      const request = ++revision;
      if (status?.state !== 'granted') {
        if (!disposed) setGranted(false);
        return;
      }
      void media.enumerateDevices().then(
        (devices) => {
          if (!disposed && request === revision) {
            setGranted(devices.some((device) => device.kind === 'videoinput'));
          }
        },
        () => {
          if (!disposed && request === revision) setGranted(false);
        },
      );
    };
    media.addEventListener('devicechange', update);
    void navigator.permissions
      .query({ name: 'camera' as PermissionName })
      .then((result) => {
        if (disposed) return;
        status = result;
        status.addEventListener('change', update);
        update();
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      status?.removeEventListener('change', update);
      media.removeEventListener('devicechange', update);
    };
  }, []);
  return granted;
}
