import { Phone, ShieldAlert, X } from 'lucide-react';

interface HelplineDrawerProps {
  onClose: () => void;
}

export function HelplineDrawer({ onClose }: HelplineDrawerProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end bg-[#0B0F14]/70 sm:items-stretch">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        className="hud-panel-solid flex max-h-[85vh] w-full flex-col rounded-t-3xl sm:max-h-full sm:w-[400px] sm:rounded-none sm:border-l sm:border-[#D4A373]/25"
        role="dialog"
        aria-label="Tourist Helpline and Safety"
      >
        <div className="flex items-center justify-between border-b border-white/10 p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[#D4A373]" />
            <h2 className="font-display text-lg font-semibold text-[#F5EFE6]">
              India Visitor Helpline
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#F5EFE6]/70 hover:bg-white/10"
            aria-label="Close helpline drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm thin-scroll">
          <div className="space-y-3">
            <div className="rounded-xl border border-[#D4A373]/30 bg-[#D4A373]/10 p-4">
              <p className="text-xs font-medium text-[#E6BE94]">24/7 Incredible India Tourist Helpline</p>
              <a
                href="tel:1800111363"
                className="mt-1 flex items-center gap-2 font-mono text-xl font-semibold tabular-nums text-[#F5EFE6] hover:text-[#E6BE94]"
              >
                <Phone className="h-4 w-4 text-[#D4A373]" />
                <span>1800-11-1363 / 1363</span>
              </a>
              <p className="mt-1 text-xs text-[#F5EFE6]/72">
                Available in 12 languages including English, Hindi, French, Spanish, German & Japanese.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href="tel:112"
                className="rounded-xl border border-white/15 bg-white/5 p-3.5 hover:border-[#D4A373]"
              >
                <p className="text-[11px] text-[#F5EFE6]/65">All-India Emergency</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F5EFE6]">112</p>
              </a>
              <a
                href="tel:1091"
                className="rounded-xl border border-white/15 bg-white/5 p-3.5 hover:border-[#D4A373]"
              >
                <p className="text-[11px] text-[#F5EFE6]/65">Women’s Helpline</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F5EFE6]">1091</p>
              </a>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4">
            <h3 className="text-sm font-semibold text-[#E6BE94]">Payments & Ticketing Tips</h3>
            <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[#F5EFE6]/80">
              <li>• Book online via official ASI portals to receive lower cashless ticket rates and skip queues.</li>
              <li>• International travelers can activate UPI One World wallets at major airports for instant QR payments.</li>
              <li>• Carry a digital or printed copy of your passport or OCI card for fee verification.</li>
            </ul>
          </div>

          <div className="border-t border-white/10 pt-4">
            <h3 className="text-sm font-semibold text-[#E6BE94]">Cultural Etiquette & AMASR Norms</h3>
            <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[#F5EFE6]/80">
              <li>• Dress modestly (covering shoulders and knees) at active temples, mosques, churches, and gurudwaras.</li>
              <li>• Remove footwear where signposted; shoe covers are provided at white marble sites like the Taj Mahal.</li>
              <li>• Drones, commercial tripods, and flash inside painted caves are prohibited under the AMASR Act.</li>
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
