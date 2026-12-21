import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { Camera, CameraOff } from 'lucide-react'

interface QRScannerProps {
  onResult: (code: string) => void
  onError?: (err: string) => void
}

/**
 * Camera-based QR code scanner using html5-qrcode.
 * Extracts the session code from the scanned URL and calls onResult.
 */
export default function QRScanner({ onResult, onError }: QRScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const [scanning, setScanning] = useState(false)
  const [permissionDenied, setPermissionDenied] = useState(false)
  const containerId = 'qr-scanner-container'

  useEffect(() => {
    return () => {
      // Clean up scanner on unmount
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {})
      }
    }
  }, [])

  const startScanning = async () => {
    try {
      const scanner = new Html5Qrcode(containerId)
      scannerRef.current = scanner
      setScanning(true)

      await scanner.start(
        { facingMode: 'environment' }, // use back camera
        { fps: 10, qrbox: { width: 200, height: 200 } },
        (decodedText) => {
          // Extract session code from URL e.g. /join?code=FUNK42
          let code = decodedText.trim()
          try {
            const url = new URL(decodedText)
            const fromParam = url.searchParams.get('code')
            if (fromParam) code = fromParam
          } catch {
            // Not a URL — use raw text as-is
          }
          scanner.stop().then(() => setScanning(false)).catch(() => {})
          onResult(code.toUpperCase())
        },
        () => {
          // QR decode error — ignored (happens on every frame with no QR)
        }
      )
    } catch (err: any) {
      setScanning(false)
      if (
        err?.name === 'NotAllowedError' ||
        String(err).includes('Permission')
      ) {
        setPermissionDenied(true)
      }
      onError?.(String(err))
    }
  }

  const stopScanning = () => {
    if (scannerRef.current?.isScanning) {
      scannerRef.current.stop().then(() => setScanning(false)).catch(() => {})
    }
  }

  if (permissionDenied) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-destructive/10 border border-destructive/30 flex items-center justify-center">
          <CameraOff size={28} className="text-destructive" />
        </div>
        <div>
          <p className="font-semibold text-white">Camera access denied</p>
          <p className="text-sm text-muted mt-1">
            Allow camera access in your browser settings, then reload the page.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Scanner viewport */}
      <div
        id={containerId}
        className={`w-full max-w-xs rounded-2xl overflow-hidden bg-black border border-border ${
          scanning ? 'min-h-[240px]' : 'hidden'
        }`}
      />

      {!scanning ? (
        <div className="flex flex-col items-center gap-4 py-4">
          <div className="w-20 h-20 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center">
            <Camera size={36} className="text-accent" />
          </div>
          <div className="text-center">
            <p className="font-semibold text-white">Scan QR Code</p>
            <p className="text-sm text-muted mt-1">
              Point your camera at the host's QR code to join instantly.
            </p>
          </div>
          <button
            onClick={startScanning}
            className="btn-primary px-6 py-2.5 text-sm"
          >
            <Camera size={15} className="mr-2 inline" />
            Start Camera
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-muted animate-pulse">Scanning for QR code…</p>
          <button
            onClick={stopScanning}
            className="btn-secondary px-5 py-2 text-sm"
          >
            Stop
          </button>
        </div>
      )}
    </div>
  )
}
