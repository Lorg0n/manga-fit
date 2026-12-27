import { useState } from 'react';
import { ArrowLeft, Trash2, Check, Target, Dices } from 'lucide-react';
import type { Preset } from '@/utils/types';
import { Toggle } from './PresetCard';
import { SiteIcon, domain, type Icons } from './SiteIcon';

interface Props {
  tempPreset: Preset;
  icons: Icons;
  generate: (reset: boolean) => void;
  isPickable: boolean;
  isExisting: boolean;
  dirty: boolean;
  onBack: () => void;
  onUpdate: (updates: Partial<Preset>) => void;
  onStartPicking: () => void;
  onSave: () => void;
  onDelete: (id: string) => void;
}

export function validSelector(value: string) {
  try { document.querySelector(value); return true; } catch { return false; }
}

export function PresetEditor({ tempPreset: preset, icons, generate, dirty, isPickable,
  isExisting, onBack, onUpdate, onStartPicking, onSave, onDelete }: Props) {
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);
  const [number, setNumber] = useState(String(preset.width));
  const setWidth = (width: number) => {
    setNumber(String(width));
    onUpdate({ width });
  };
  const error = !preset.name.trim() ? 'Enter a name.' :
    !preset.urlPattern.trim() ? 'Enter a URL pattern.' :
    !validSelector(preset.selector) ? 'Enter a valid CSS selector.' :
    !Number.isInteger(+number) || +number < 10 || +number > 200 ? 'Enter a width from 10 to 200.' : '';
  return <section className="editor-view">
    <header className="editor-header">
      <button aria-label="Back" onClick={() => dirty ? setConfirm('leave') : onBack()}><ArrowLeft size={17} /></button>
      <strong>{isExisting ? 'Edit preset' : 'New preset'}</strong>
      <Toggle preset={preset} change={() => onUpdate({ enabled: !preset.enabled })} />
    </header>
    <div className="editor-content">
      <div className="icon-tools">
        <button onClick={() => generate(false)} title="Generate another pixel icon">
          <SiteIcon preset={preset} icons={icons} /><Dices size={15}/> New icon
        </button>
        {icons.custom[preset.id] !== undefined &&
          <button onClick={() => generate(true)}>{icons.pixels || !domain(preset.urlPattern) ? 'Use default' : 'Use site icon'}</button>}
      </div>
      <div>
        <div className="slider-header">
          <label htmlFor="percent">Width</label>
          <div className="numeric">
            <input id="percent" type="number" min={10} max={200} value={number}
              onChange={event => {
                const value = event.target.valueAsNumber;
                setNumber(event.target.value);
                if (Number.isInteger(value) && value >= 10 && value <= 200) onUpdate({ width: value });
              }} /> %
          </div>
        </div>
        <input aria-label="Width slider" type="range" min={10} max={200} value={preset.width}
          onChange={event => setWidth(event.target.valueAsNumber)} />
        <div className="quick">
          {[25,50,75,100,150].map(value =>
            <button key={value} aria-pressed={+number === value} onClick={() => setWidth(value)}>{value}%</button>)}
        </div>
      </div>
      <label className="form-group">Name
        <input value={preset.name} onChange={e => onUpdate({ name: e.target.value })} />
      </label>
      <label className="form-group">URL pattern · * matches any text
        <input spellCheck={false} value={preset.urlPattern} onChange={e => onUpdate({ urlPattern: e.target.value })} />
      </label>
      <div className="form-group">
        <label htmlFor="selector">CSS selector</label>
        <div className="input-row">
          <input id="selector" spellCheck={false} value={preset.selector} onChange={e => onUpdate({ selector: e.target.value })} />
          <button disabled={!isPickable} aria-label="Pick on page" onClick={onStartPicking}><Target size={16}/></button>
        </div>
      </div>
      {error && <span role="alert" className="error">{error}</span>}
    </div>
    <footer className="actions">
      {confirm && <strong>{confirm === 'leave' ? 'Save changes?' : 'Delete preset?'}</strong>}
      {confirm && <button onClick={() => setConfirm(null)}>Cancel</button>}
      {confirm === 'leave' && <button onClick={onBack}>Discard</button>}
      {isExisting && confirm !== 'leave' &&
        <button className="btn-danger" onClick={() => confirm ? onDelete(preset.id) : setConfirm('delete')}>
          <Trash2 size={14}/>Delete
        </button>}
      {confirm !== 'delete' && <button className="btn-save" disabled={!!error} onClick={onSave}><Check size={15}/>Save</button>}
    </footer>
  </section>;
}
