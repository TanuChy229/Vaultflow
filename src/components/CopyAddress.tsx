import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/cn'

/** Copies the full address. Shows a real confirmation, or an error if the browser blocks the clipboard. */
export function CopyAddress({ address, label = 'Copy address', className }: { address: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      toast.success('Address copied')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Copy failed. Select the address and copy it manually.')
    }
  }
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={label}
      title={label}
      className={cn('inline-flex size-10 items-center justify-center rounded-full transition-all hover:scale-105 active:scale-95', className)}
      style={{ background: 'rgba(11,36,71,0.07)', color: 'var(--navy-800)' }}
    >
      {copied ? <Check className="size-4" style={{ color: 'var(--success)' }} /> : <Copy className="size-4" />}
    </button>
  )
}
