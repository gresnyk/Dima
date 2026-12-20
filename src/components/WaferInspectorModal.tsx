import { X } from 'lucide-react';
import type { ActiveCpu, Language } from '../game/types';
import { NODES_LIST, TECH_BY_ID } from '../game/techData';
import { calculateWaferStats } from '../game/wafer';
import { UI_STRINGS } from '../game/i18n';
import { WaferMapSvg } from './WaferMapSvg';

interface WaferInspectorModalProps {
  cpu: ActiveCpu;
  nodeMaturity: number;
  lang: Language;
  onClose: () => void;
}

export function WaferInspectorModal({
  cpu,
  nodeMaturity,
  lang,
  onClose,
}: WaferInspectorModalProps) {
  const t = UI_STRINGS[lang];
  const node =
    (cpu.nodeId ? TECH_BY_ID[cpu.nodeId] : undefined) ??
    NODES_LIST.find((n) => n.nm === cpu.nodeNm) ??
    NODES_LIST[0];

  const perfectPct = cpu.perfectYieldPercent ?? cpu.yieldPercent;
  const binnablePct = cpu.binnablePercent ?? 0;

  let chipletCount = 1;
  if (cpu.topology === 'chiplet') {
    const hw = cpu.hardwareClass ?? 'cpu';
    if (hw === 'gpu') {
      const sm = cpu.shaderUnits ?? 16;
      chipletCount = sm >= 96 ? 4 : sm >= 48 ? 3 : 2;
    } else if (hw === 'ai') {
      const tc = cpu.tensorCores ?? 128;
      chipletCount = tc >= 256 ? 4 : tc >= 128 ? 3 : 2;
    } else {
      chipletCount = cpu.cores >= 16 ? 4 : cpu.cores >= 6 ? 3 : 2;
    }
  }
  const effectiveDieMm2 =
    cpu.topology === 'chiplet'
      ? Math.max(24, Math.round((cpu.dieSizeMm2 * 0.72) / chipletCount))
      : cpu.dieSizeMm2;

  const waferStats = calculateWaferStats(
    effectiveDieMm2,
    cpu.nodeNm,
    perfectPct,
    binnablePct,
    node.waferCost ?? 0.14
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wafer-inspector-title"
      data-testid="wafer-inspector-modal"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-700/90 bg-[#0E1420] p-4 shadow-2xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="wafer-inspector-title"
            className="text-sm font-bold text-white truncate"
          >
            {t.wafer.waferTitle} · {cpu.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="h-9 w-9 rounded-lg border border-slate-700/80 bg-[#111827] flex items-center justify-center text-slate-400 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <WaferMapSvg
          title={cpu.name}
          nodeNm={cpu.nodeNm}
          dieSizeMm2={effectiveDieMm2}
          waferStats={waferStats}
          nodeMaturity={nodeMaturity}
          lang={lang}
          seed={cpu.nodeNm + cpu.cores * 19 + cpu.clockMhz}
        />
      </div>
    </div>
  );
}
