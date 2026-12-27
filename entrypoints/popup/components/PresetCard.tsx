import { Power } from 'lucide-react';
import type { Preset } from '@/utils/types';
import { SiteIcon, type Icons } from './SiteIcon';

export function Toggle({ preset, change }: { preset: Preset; change: () => void }) {
  return <label className="switch">
    <input type="checkbox" role="switch" aria-label={`Enable ${preset.name}`}
      checked={preset.enabled} onChange={change} />
  </label>;
}

interface Props {
  preset: Preset;
  icons: Icons;
  matches: boolean;
  onEditClick: (preset: Preset) => void;
  onTogglePreset: (id: string) => void;
}

export function PresetCard({ preset, icons, matches, onEditClick, onTogglePreset }: Props) {
  return <div className={`preset-card ${!preset.enabled ? 'off' : matches ? 'current' : ''}`}>
    <button className="preset-info" aria-current={matches && preset.enabled ? "true" : undefined} onClick={() => onEditClick(preset)}>
      <SiteIcon preset={preset} icons={icons} />
      <span className="identity">
        <span className="preset-name" title={preset.name}>{preset.name}</span>
        <span className="preset-pattern" title={preset.urlPattern}>{preset.urlPattern}</span>
      </span>
      <span className="scale">{preset.width}%</span>
    </button>
    <button
      className="preset-power"
      role="switch"
      aria-checked={preset.enabled}
      aria-label={`Enable ${preset.name}`}
      title={preset.enabled ? 'Disable preset' : 'Enable preset'}
      onClick={() => onTogglePreset(preset.id)}
    >
      <Power size={16} aria-hidden="true" />
    </button>
  </div>;
}
