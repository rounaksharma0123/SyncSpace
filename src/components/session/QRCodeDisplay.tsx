import { QRCodeSVG } from 'qrcode.react'

interface QRCodeDisplayProps {
  value: string
  size?: number
}

export default function QRCodeDisplay({ value, size = 180 }: QRCodeDisplayProps) {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="bg-white p-4 rounded-2xl shadow-lg">
        <QRCodeSVG
          value={value}
          size={size}
          bgColor="#ffffff"
          fgColor="#0a0a0f"
          level="M"
          includeMargin={false}
        />
      </div>
      <p className="text-xs text-muted text-center">Scan to join the session</p>
    </div>
  )
}
