import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Barcode, Loader2, X } from 'lucide-react';
import { playScanBeep } from '../utils/format';

interface IsbnBarcodeReaderProps {
  onDetected: (isbn: string) => void;
  onCancel?: () => void;
  continuous?: boolean;
  label?: string;
}

export function IsbnBarcodeReader({
  onDetected,
  onCancel,
  continuous = true,
  label = 'ESCÁNER ISBN (EAN-13)',
}: IsbnBarcodeReaderProps) {
  const rawId = useId();
  const containerId = `isbn-reader-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const stoppedRef = useRef(false);
  const [status, setStatus] = useState('Iniciando cámara...');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    stoppedRef.current = false;

    const scanner = new Html5Qrcode(containerId, {
      formatsToSupport: [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
      ],
      verbose: false,
    });
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: { width: 260, height: 120 },
          aspectRatio: 1.5,
        },
        (decodedText) => {
          if (!active || stoppedRef.current) return;
          const digits = decodedText.replace(/[^0-9]/g, '');
          if (digits.length < 10) return;

          const now = Date.now();
          // Evita lecturas duplicadas en menos de 1.4s del mismo libro
          if (lastScanRef.current.code === digits && now - lastScanRef.current.at < 1400) {
            return;
          }
          lastScanRef.current = { code: digits, at: now };

          if (navigator.vibrate) navigator.vibrate(70);
          playScanBeep(true);

          if (!continuous) {
            stoppedRef.current = true;
            scanner
              .stop()
              .catch(() => {})
              .finally(() => onDetected(digits));
          } else {
            onDetected(digits);
          }
        },
        () => {
          // Ignore per-frame scan misses
        }
      )
      .then(() => {
        if (active) setStatus('Apuntá al código de barras de la contratapa (978...)');
      })
      .catch(() => {
        if (active) {
          setError(
            'No pudimos abrir la cámara. Verificá los permisos del navegador o usá un lector USB / ingreso manual.'
          );
        }
      });

    return () => {
      active = false;
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [containerId, continuous, onDetected]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between bg-[#0D0D0F] text-white px-3.5 py-2.5 rounded-[10px] border-2 border-[#0D0D0F]">
        <span className="font-mono-nexo text-[11px] uppercase tracking-wider text-[#F5D000] flex items-center gap-2">
          <Barcode className="w-4 h-4" />
          {label}
          {continuous && (
            <span className="px-1.5 py-0.5 rounded bg-[#901D78] text-white text-[9px]">
              RÁFAGA
            </span>
          )}
        </span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-white/80 hover:text-white cursor-pointer"
            aria-label="Cerrar lector ISBN"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {error ? (
        <div className="p-4 rounded-[10px] bg-[#F7EAF4] border-2 border-[#901D78] text-xs font-medium text-[#6D145B]">
          {error}
        </div>
      ) : (
        <div className="relative rounded-[12px] overflow-hidden border-2 border-[#0D0D0F] shadow-[4px_4px_0_#0D0D0F] bg-[#0D0D0F] min-h-[240px]">
          <div id={containerId} className="w-full" />
          <div className="px-3 py-2 bg-[#0D0D0F]/95 text-center font-mono-nexo text-[11px] text-[#F5D000] flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{status}</span>
          </div>
        </div>
      )}
    </div>
  );
}
