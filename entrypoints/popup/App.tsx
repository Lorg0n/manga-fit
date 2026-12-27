import { useState, useEffect } from 'react';
import { browser, storage } from '#imports';
import { doesUrlMatch, generateSmartPattern } from '@/utils/helpers';
import type { Preset } from '@/utils/types';
import { PresetCard } from './components/PresetCard';
import { cacheIcon, defaults, type Icons } from './components/SiteIcon';
import { PresetEditor, validSelector } from './components/PresetEditor';
import { Search, Target, Plus, Settings, ArrowLeft } from 'lucide-react';
import './App.css';

type View = 'list' | 'edit' | 'settings';
type Theme = 'system' | 'light' | 'dark';
const themeKey = 'local:mangafit_theme';

function App() {
  const [currentUrl, setCurrentUrl] = useState('');
  const [currentTabId, setCurrentTabId] = useState<number | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [view, setView] = useState<View>('list');
  const [icons, setIcons] = useState<Icons>(defaults);
  const [draftIcon, setDraftIcon] = useState<number | null | undefined>();
  const [regenerate, setRegenerate] = useState(false);
  const [initial, setInitial] = useState<Preset | null>(null);
  const [cacheReady, setCacheReady] = useState(false);
  const updateIcons = async (next: Icons) => {
    try {
      await storage.setItem('local:mangafit_icons', next);
      setIcons(next);
      setRegenerate(false);
    } catch { setError('Could not save icons.'); }
  };
  const [tempPreset, setTempPreset] = useState<Preset | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [theme, setTheme] = useState<Theme>('system');
  const [error, setError] = useState('');
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    void browser.runtime.getPlatformInfo().then(({ os }) => {
      const android = os === 'android';
      setIsAndroid(android);
      if (android) document.body.dataset.platform = 'android';
    });
    void storage.getItem<Icons>('local:mangafit_icons').then(saved => setIcons(saved ?? defaults));
    void storage.getItem<Theme>(themeKey).then(value => setTheme(value ?? 'system'));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    browser.tabs.query({ active: true, currentWindow: true }).then(async (tabs) => {
      if (tabs[0]?.url) {
        setCurrentUrl(tabs[0].url);
        if (tabs[0].favIconUrl && !tabs[0].incognito) {
          void cacheIcon(tabs[0].url, tabs[0].favIconUrl).then(() => setCacheReady(true)).catch(() => {});
        }
        const tabId = tabs[0].id || null;
        setCurrentTabId(tabId);
        
        if (tabId) {
          const result = await browser.tabs.sendMessage(tabId, { action: 'STOP_PICKING' }).catch(() => undefined);
          if (result?.draft) {
            setTempPreset(result.draft);
            setDraftIcon(result.icon);
            setView('edit');
          }
        }
      }
    }).catch(() => setError('Could not read the current tab.'));

    storage.getItem<Preset[]>('local:mangafit_presets').then((storedPresets) => {
      setPresets(storedPresets || []);
    });
  }, []);

  useEffect(() => {
    const handleUnload = () => {
      if (view === 'edit' && currentTabId) {
        void browser.tabs.sendMessage(currentTabId, { action: 'CLEAR_PREVIEW' }).catch(() => {});
      }
    };

    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('unload', handleUnload);

    return () => {
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('unload', handleUnload);
    };
  }, [view, currentTabId]);

  const savePresetsToStorage = async (newPresets: Preset[]) => {
    await storage.setItem('local:mangafit_presets', newPresets);
    setPresets(newPresets);
  };

  const startPicking = async () => {
    if (currentTabId === null) return;
    setError('');
    try {
      const popupTab = isAndroid ? await browser.tabs.getCurrent().catch(() => undefined) : undefined;
      const response = await browser.tabs.sendMessage(currentTabId, {
        action: 'START_PICKING',
        draft: tempPreset,
        icon: draftIcon,
        touch: isAndroid,
        theme,
      });
      if (response?.status !== 'started') throw new Error('Picker unavailable');
      if (popupTab?.id != null && popupTab.id !== currentTabId) {
        await browser.tabs.remove(popupTab.id).catch(() => window.close());
      } else {
        window.close();
      }
    } catch {
      setError('Could not start panel selection. Open a regular web page and try again.');
    }
  };

  const handleEditClick = (preset: Preset) => {
    setError('');
    setInitial(preset);
    setTempPreset({ ...preset });
    setView('edit');
  };

  const handleCreateManual = () => {
    let defaultName = 'New Preset';
    let defaultPattern = '*';
    
    if (isPickable) {
      try {
        const urlObj = new URL(currentUrl);
        defaultName = urlObj.hostname;
        defaultPattern = generateSmartPattern(currentUrl);
      } catch (e) {
        // Safe fallback
      }
    }

    let uniqueName = defaultName;
    let counter = 1;
    while (presets.some(p => p.name === uniqueName)) {
      counter++;
      uniqueName = `${defaultName} (${counter})`;
    }

    const newPreset: Preset = {
      id: Date.now().toString(),
      name: uniqueName,
      urlPattern: defaultPattern,
      selector: 'img',
      width: 100,
      enabled: true,
    };

    setError('');
    setInitial(newPreset);
    setTempPreset(newPreset);
    setView('edit');
  };

  const handleTogglePresetInList = async (id: string) => {
    const updated = presets.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p
    );
    await savePresetsToStorage(updated).catch(() => setError('Could not update preset.'));
  };

  const handleUpdateTempPreset = (updates: Partial<Preset>) => {
    if (tempPreset) {
      const nextPreset = { ...tempPreset, ...updates };
      setTempPreset(nextPreset);

      if (currentTabId) {
        browser.tabs.sendMessage(currentTabId, validSelector(nextPreset.selector) && doesUrlMatch(currentUrl, nextPreset.urlPattern) ? { action: 'APPLY_PREVIEW', preset: nextPreset } : { action: 'CLEAR_PREVIEW' }).catch(() => {});
      }
    }
  };

  const handleBackToList = () => {
    if (currentTabId) {
      browser.tabs.sendMessage(currentTabId, { action: 'CLEAR_PREVIEW' }).catch(() => {});
    }
    setError('');
    setView('list');
    setDraftIcon(undefined);
    setTempPreset(null);
  };

  const handleSavePreset = async () => {
    if (!tempPreset) return;

    if (currentTabId) {
      await browser.tabs.sendMessage(currentTabId, { action: 'CLEAR_PREVIEW' }).catch(() => {});
    }

    let updatedPresets: Preset[];
    const exists = presets.some((p) => p.id === tempPreset.id);

    if (exists) {
      updatedPresets = presets.map((p) => (p.id === tempPreset.id ? tempPreset : p));
    } else {
      updatedPresets = [...presets, tempPreset];
    }

    try {
      await browser.storage.local.set({ mangafit_presets: updatedPresets, mangafit_icons: editorIcons });
      setPresets(updatedPresets);
      setIcons(editorIcons);
    } catch {
      setError('Could not save changes. Try again.');
      return;
    }
    setError('');
    setView('list');
    setDraftIcon(undefined);
    setTempPreset(null);
  };

  const handleDeletePreset = async (id: string) => {
    if (currentTabId) {
      await browser.tabs.sendMessage(currentTabId, { action: 'CLEAR_PREVIEW' }).catch(() => {});
    }
    const updated = presets.filter((p) => p.id !== id);
    const custom = { ...icons.custom };
    delete custom[id];
    try {
      await browser.storage.local.set({ mangafit_presets: updated, mangafit_icons: { ...icons, custom } });
      setPresets(updated);
      setIcons({ ...icons, custom });
    } catch {
      setError('Could not delete preset.');
      return;
    }
    setError('');
    setView('list');
    setDraftIcon(undefined);
    setTempPreset(null);
  };

  const isPickable = currentUrl && (currentUrl.startsWith('http://') || currentUrl.startsWith('https://'));

  const editorIcons = { ...icons, custom: { ...icons.custom } };
  if (tempPreset && draftIcon !== undefined) {
    if (draftIcon === null) delete editorIcons.custom[tempPreset.id];
    else editorIcons.custom[tempPreset.id] = draftIcon;
  }
  const matches = (preset: Preset) => !!isPickable && doesUrlMatch(currentUrl, preset.urlPattern);
  const filteredPresets = presets.filter((p) => {
    const query = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(query) ||
      p.urlPattern.toLowerCase().includes(query) ||
      p.selector.toLowerCase().includes(query)
    );
  }).sort((a, b) => Number(matches(b)) - Number(matches(a)));

  return (
    <div className="container">
      {view === 'list' && <header className="brand">
        <img src={browser.runtime.getURL('/icon/48.png')} alt="" />
        <strong>MangaFit</strong>
        <button className="btn-icon" aria-label="Settings" onClick={() => setView('settings')}><Settings size={17} /></button>
      </header>}
      {error && <p className="error" role="alert">{error}</p>}
      {view === 'settings' ? (
        <section className="settings">
          <header className="editor-header">
            <button aria-label="Back" onClick={() => { setView('list'); setRegenerate(false); }}><ArrowLeft size={17}/></button>
            <strong>Settings</strong>
          </header>
          <div className="workspace">
            Appearance
            <div className="quick themes">
              {(['system','light','dark'] as const).map(mode =>
                <button key={mode} aria-pressed={theme === mode} onClick={async () => {
                  try {
                    await storage.setItem(themeKey, mode);
                    setTheme(mode);
                  } catch { setError('Could not save theme.'); }
                }}><i className={mode}/>{mode}</button>)}
            </div>
            <button className="setting" onClick={() => updateIcons({ ...icons, pixels: !icons.pixels })}>
              Preset icons <span>{icons.pixels ? 'Pixel art' : 'Automatic'}</span>
            </button>
            {regenerate ? <div className="actions">
              <strong>Replace automatic pixel icons?</strong>
              <button onClick={() => setRegenerate(false)}>Cancel</button>
              <button className="btn-primary" onClick={() => updateIcons({ ...icons, generation: icons.generation + 1 })}>Generate</button>
            </div> : <button className="setting" onClick={() => setRegenerate(true)}>Generate new pixel icons <span>↻</span></button>}
            <div className="about"><img width="24" src={browser.runtime.getURL('/icon/48.png')} alt=""/> MangaFit {browser.runtime.getManifest().version}</div>
          </div>
        </section>
      ) : view === 'list' ? (
        <>
          <section className="workspace reader-workspace">
            {!presets.length && <div className="reader-art" aria-hidden="true">
              <div className="comic-sheet">
                <i /><i /><i /><i />
              </div>
            </div>}
            <p>{isPickable ? new URL(currentUrl).hostname : 'Open a web page to select panels.'}</p>
            <div className="add-actions">
              <button onClick={startPicking} className="btn-primary" disabled={!isPickable}><Target size={16} /> Pick on page</button>
              <button onClick={handleCreateManual}><Plus size={16} /> Add preset</button>
            </div>
          </section>
          <section className="list-content">
            <h2>Presets <span>{presets.length}</span></h2>
          {presets.length > 0 && <div className="search-box">
            <span className="search-icon"><Search size={14} /></span>
            <input
              type="text"
              aria-label="Search presets"
              placeholder="Search presets"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>}

          <div className="presets-list">
            {filteredPresets.length === 0 ? (
              <div className="empty-state">
                <strong>{presets.length ? 'No matching presets' : 'No presets yet'}</strong>
                <p>{presets.length ? 'Try another search.' : 'Pick a panel or add a preset manually.'}</p>
              </div>
            ) : (
              filteredPresets.map((preset) => (
                <PresetCard
                  key={preset.id + String(cacheReady)}
                  preset={preset}
                  icons={icons}
                  matches={matches(preset)}
                  onEditClick={handleEditClick}
                  onTogglePreset={handleTogglePresetInList}
                />
              ))
            )}
          </div>

          </section>
        </>
      ) : (
        tempPreset && (
          <PresetEditor
            tempPreset={tempPreset}
            icons={editorIcons}
            dirty={draftIcon !== undefined || JSON.stringify(initial) !== JSON.stringify(tempPreset)}
            generate={reset => setDraftIcon(reset ? null :
              (editorIcons.custom[tempPreset.id] ?? icons.generation) + 1)}
            isExisting={presets.some(preset => preset.id === tempPreset.id)}
            isPickable={!!isPickable}
            onBack={handleBackToList}
            onUpdate={handleUpdateTempPreset}
            onStartPicking={startPicking}
            onSave={handleSavePreset}
            onDelete={handleDeletePreset}
          />
        )
      )}
    </div>
  );
}

export default App;