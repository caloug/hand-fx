// All DOM for the studio. Takes an `app` object (state, actions) so it holds no logic of its own.
import { EFFECTS, EFFECT_BY_ID, CATEGORIES, PRESETS, effectsIn } from './effectRegistry.js';
import { GESTURES, LABEL } from './gestureInfo.js';
import { icon } from './icons.js';
import { ASPECTS } from './record.js';
import { models } from './model/library.js';
import { ACCEPT } from './model/loadModel.js';

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, html = '') => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else n[k] = v; } if (html) n.innerHTML = html; return n; };
const HUES = [null, 0, 25, 50, 140, 190, 260, 320];

export function createUI(app) {
  const { state, engine, actions } = app;
  const sheets = ['library', 'settings', 'guide'];
  let libCat = 'All', openFx = null, toastT = 0, gestT = 0;
  const desktop = matchMedia('(min-width: 1024px)');
  const readout = { hands: 'Show your hands', gesture: '' };
  const paintReadout = () => { $('statusText').textContent = readout.gesture ? `${readout.hands} · ${readout.gesture}` : readout.hands; };

  // ---- static icon buttons
  const setIcon = (id, name) => { $(id).innerHTML = icon(name); };
  setIcon('guideBtn', 'help'); setIcon('settingsBtn', 'gear'); setIcon('libraryBtn', 'grid'); setIcon('clearBtn', 'trash'); setIcon('shotBtn', 'shot'); setIcon('flipBtn', 'flip');
  document.querySelectorAll('[data-close]').forEach((b) => { b.innerHTML = icon('close'); b.addEventListener('click', closeSheets); });

  // ---- sheets
  function openSheet(id) {
    if (id === 'library' && desktop.matches) { renderLibrary(); return; } // docked sidebar, always visible
    closeSheets(true); $(id).hidden = false; $('scrim').hidden = false; if (id === 'library') renderLibrary(); if (id === 'settings') renderSettings(); if (id === 'guide') renderGuide(); $(id).querySelector('[data-close]')?.focus(); }
  function closeSheets(keepScrim) { for (const s of sheets) if (!(s === 'library' && desktop.matches)) $(s).hidden = true; if (keepScrim !== true) $('scrim').hidden = true; }
  // The library is a docked sidebar on desktop and a bottom sheet on small screens.
  function syncLayout() { if (!$('studio').hidden) { if (desktop.matches) { $('library').hidden = false; $('scrim').hidden = !sheets.some((x) => x !== 'library' && !$(x).hidden); renderLibrary(); } else if ($('scrim').hidden) $('library').hidden = true; } }
  desktop.addEventListener('change', syncLayout);
  $('scrim').addEventListener('click', () => closeSheets());
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheets(); });
  $('libraryBtn').addEventListener('click', () => openSheet('library'));
  $('settingsBtn').addEventListener('click', () => openSheet('settings'));
  $('guideBtn').addEventListener('click', () => openSheet('guide'));

  // ---- presets + strip
  function renderPresets() {
    for (const box of [$('presets'), $('libPresets')]) {
      box.innerHTML = '';
      for (const p of PRESETS) {
        const b = el('button', { class: 'chip' + (state.preset === p.id ? ' on' : ''), type: 'button', title: p.desc }, p.name);
        b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', state.preset === p.id);
        b.addEventListener('click', () => actions.applyPreset(p.id));
        box.appendChild(b);
      }
    }
  }
  function renderStrip() {
    const box = $('effectStrip'); box.innerHTML = '';
    const list = EFFECTS.filter((e) => state.enabled.includes(e.id));
    if (!list.length) box.appendChild(el('span', { class: 'note' }, 'No effects on. Open Effects to add some.'));
    for (const d of list) {
      const b = el('button', { class: 'chip on', type: 'button', title: `${d.name}: ${d.trigger}` }, `${icon(d.icon, 16)}<span>${d.name}</span>`);
      b.addEventListener('click', () => actions.toggleEffect(d.id, false));
      box.appendChild(b);
    }
  }

  // ---- library
  function renderLibrary() {
    const tabs = $('libTabs'); tabs.innerHTML = '';
    for (const c of ['All', ...CATEGORIES]) {
      const b = el('button', { class: 'chip' + (libCat === c ? ' on' : ''), type: 'button' }, c);
      b.addEventListener('click', () => { libCat = c; renderLibrary(); });
      tabs.appendChild(b);
    }
    const box = $('libCards'), keep = box.scrollTop; box.innerHTML = '';
    const list = libCat === 'All' ? EFFECTS : effectsIn(libCat);
    for (const d of list) box.appendChild(card(d));
    box.scrollTop = keep;
  }
  function card(d) {
    const on = state.enabled.includes(d.id), open = openFx === d.id;
    const c = el('article', { class: 'card' + (on ? ' on' : '') + (open ? ' open' : '') });
    const main = el('div', { class: 'row-main', role: 'button', tabIndex: 0 });
    main.setAttribute('aria-expanded', open);
    main.innerHTML = `${icon(d.icon, 18)}<div class="row-title"><b>${d.name}${d.experimental ? '<span class="badge">Experimental</span>' : ''}</b><span class="trig">${d.trigger}</span></div>`;
    const sw = el('label', { class: 'switch', title: on ? 'Turn off' : 'Turn on' }, `<input type="checkbox" ${on ? 'checked' : ''} aria-label="Enable ${d.name}"><i></i>`);
    sw.addEventListener('click', (e) => e.stopPropagation());
    sw.querySelector('input').addEventListener('change', (e) => { actions.toggleEffect(d.id, e.target.checked); renderLibrary(); });
    main.appendChild(sw);
    const toggleOpen = () => { openFx = openFx === d.id ? null : d.id; renderLibrary(); };
    main.addEventListener('click', toggleOpen);
    main.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleOpen(); } });
    c.appendChild(main);
    if (open) { const det = el('div', { class: 'detail' }, `<p>${d.description}</p><p>${d.hint || ''}</p>`); det.appendChild(fxSettings(d)); c.appendChild(det); }
    return c;
  }
  function fxSettings(d) {
    const s = engine.settingsFor(d.id), box = el('div', { class: 'fx-settings' });
    const row = (label, ctl) => { const r = el('div', { class: 'row' }); r.append(el('label', {}, label), ctl); box.appendChild(r); };
    const inten = el('input', { type: 'range', min: 0.3, max: 2.5, step: 0.1, value: s.intensity, ariaLabel: 'Intensity' });
    inten.addEventListener('input', () => actions.setEffect(d.id, 'intensity', +inten.value));
    row('Intensity', inten);
    const sw = el('div', { class: 'swatch' });
    for (const h of HUES) {
      const b = el('button', { type: 'button', title: h == null ? 'Default colour' : `Hue ${h}`, className: (s.hue === h ? 'on' : '') });
      b.style.background = h == null ? 'conic-gradient(#ff3cac,#ffc857,#35e08f,#22d3ee,#8b5cff,#ff3cac)' : `hsl(${h} 90% 58%)`;
      b.addEventListener('click', () => { actions.setEffect(d.id, 'hue', h); renderLibrary(); });
      sw.appendChild(b);
    }
    row('Colour', sw);
    if (d.triggerChoices) {
      const sel = el('select', { ariaLabel: 'Trigger' });
      for (const [v, l] of d.triggerChoices) sel.add(new Option(l, v, false, (s.trigger || d.triggers[0]) === v));
      sel.addEventListener('change', () => actions.setEffect(d.id, 'trigger', sel.value));
      row('Trigger', sel);
    }
    for (const o of d.options || []) {
      const sel = el('select', { ariaLabel: o.label });
      for (const [v, l] of o.values) sel.add(new Option(l, v, false, String(s[o.key]) === String(v)));
      sel.addEventListener('change', () => actions.setEffect(d.id, o.key, isNaN(+sel.value) ? sel.value : +sel.value));
      row(o.label, sel);
    }
    if (d.panel === 'models') box.appendChild(modelsPanel());
    if (d.panel === 'vanish') box.appendChild(vanishPanel(d));
    const reset = el('button', { class: 'btn', type: 'button' }, 'Reset to default');
    reset.addEventListener('click', () => { actions.resetEffect(d.id); renderLibrary(); });
    box.appendChild(reset);
    return box;
  }

  // Upload your own 3D models, one per side of the screen. Files stay in this browser.
  function modelsPanel() {
    const wrap = el('div', { class: 'panel' });
    const paint = () => {
      wrap.innerHTML = '';
      [['Left of the screen', 0], ['Right of the screen', 1]].forEach(([label, i]) => {
        const sl = models.slots[i], r = el('div', { class: 'row model-row' });
        const meta = el('div', { class: 'model-meta' }, `<span>${label}</span><small>${sl.busy ? 'Loading' : sl.error ? sl.error : sl.name || 'Built-in shape'}</small>`);
        if (sl.error) meta.classList.add('err');
        const input = el('input', { type: 'file', accept: ACCEPT, hidden: true, ariaLabel: `Model for ${label}` });
        input.addEventListener('change', async () => { const f = input.files[0]; if (f) await models.set(i, f); });
        const pick = el('button', { class: 'btn', type: 'button' }, sl.name ? 'Replace' : 'Upload');
        pick.addEventListener('click', () => input.click());
        const acts = el('div', { class: 'model-actions' }); acts.append(pick);
        if (sl.name) { const rm = el('button', { class: 'btn', type: 'button' }, 'Remove'); rm.addEventListener('click', () => models.clear(i)); acts.append(rm); }
        r.append(meta, acts, input); wrap.appendChild(r);
      });
      wrap.appendChild(el('p', { class: 'note' }, 'STL, STEP, OBJ, GLB or PLY. Files stay on this device and are never uploaded. A hand on the left half of the screen shows the left model, the right half shows the right one.'));
    };
    paint();
    const off = models.onChange(() => { if (!wrap.isConnected) { off(); return; } paint(); });
    return wrap;
  }

  // Vanish needs one picture of the empty background.
  function vanishPanel(d) {
    const wrap = el('div', { class: 'panel' }), inst = engine.instances.get(d.id);
    const msg = !inst ? 'Turn the effect on first.' : inst.status === 'ready' ? 'Background captured.' : inst.status === 'capturing' ? 'Capturing' : inst.status === 'stale' ? 'The picture size changed. Capture again.' : 'No background captured yet.';
    const r = el('div', { class: 'row model-row' }), meta = el('div', { class: 'model-meta' }, `<span>Background</span><small>${msg}</small>`);
    const b = el('button', { class: 'btn', type: 'button', disabled: !inst || inst.status === 'capturing' }, inst && inst.status === 'ready' ? 'Capture again' : 'Capture background');
    b.addEventListener('click', async () => { await inst.capture(); renderLibrary(); });
    r.append(meta, b); wrap.appendChild(r);
    wrap.appendChild(el('p', { class: 'note' }, 'Press the button, then step out of the picture for five seconds. The picture is kept in memory only and is gone when you close the page. Keep the camera still and the light steady.'));
    return wrap;
  }

  // ---- settings
  function renderSettings() {
    const f = $('settingsForm'); f.innerHTML = '';
    const group = (title, ...rows) => { const g = el('div', { class: 'group' }, `<h3>${title}</h3>`); g.append(...rows); f.appendChild(g); };
    const row = (label, ctl, cls = '') => { const r = el('div', { class: 'row ' + cls }); r.append(el('label', {}, label), ctl); return r; };
    const select = (opts, cur, on) => { const s = el('select'); for (const [v, l] of opts) s.add(new Option(l, v, false, String(cur) === String(v))); s.addEventListener('change', () => on(s.value)); return s; };
    const toggle = (cur, on) => { const l = el('label', { class: 'switch' }, `<input type="checkbox" ${cur ? 'checked' : ''}><i></i>`); l.querySelector('input').addEventListener('change', (e) => on(e.target.checked)); return l; };
    const range = (min, max, step, cur, on) => { const r = el('input', { type: 'range', min, max, step, value: cur }); r.addEventListener('input', () => on(+r.value)); return r; };
    const busy = app.recording;

    const devSel = select([['', 'Default camera'], ...app.devices.map((d, i) => [d.deviceId, d.label || `Camera ${i + 1}`])], state.deviceId || '', (v) => actions.setCamera(v || null));
    group('Camera', row('Device', devSel), row('Mirror picture', toggle(state.mirror, (v) => actions.set('mirror', v))),
      row('Call view (press C to return)', (() => { const b = el('button', { class: 'btn' }, 'Open call view'); b.addEventListener('click', () => { closeSheets(); actions.callView(); }); return b; })()),
      row('Show hand points (debug)', toggle(state.showDebug, (v) => actions.set('showDebug', v))));
    group('Performance', row('Quality', select([['low', 'Low (fastest)'], ['medium', 'Medium'], ['high', 'High']], state.quality, (v) => actions.set('quality', v))),
      row('Effect intensity', range(0.3, 2.5, 0.1, state.gain ?? 1, (v) => actions.set('gain', v))),
      row('Glow (bloom)', toggle(state.bloom !== false, (v) => actions.set('bloom', v))),
      row('Darken camera', range(0, 0.5, 0.02, state.dim, (v) => actions.set('dim', v))),
      el('p', { class: 'note' }, 'Low halves the tracking rate and uses fewer particles. Use it on older phones.'));
    group('Recording', row('Format', select(Object.keys(ASPECTS).map((a) => [a, a]), state.aspect, (v) => actions.set('aspect', v))),
      row('Resolution', select([['720p', '720p'], ['1080p', '1080p']], state.res, (v) => actions.set('res', v))),
      row('Frame rate', select([[24, '24 fps'], [30, '30 fps'], [60, '60 fps']], state.fps, (v) => actions.set('fps', +v))),
      row('Countdown', select([[0, 'Off'], [3, '3 s'], [5, '5 s'], [10, '10 s']], state.countdown, (v) => actions.set('countdown', +v))),
      row('Auto-stop', select([[0, 'Off'], [15, '15 s'], [30, '30 s'], [60, '60 s'], [180, '3 min']], state.maxSeconds, (v) => actions.set('maxSeconds', +v))),
      row('Record microphone', toggle(state.mic, (v) => actions.set('mic', v))),
      el('p', { class: 'note' }, busy ? 'Stop the recording to change format or resolution.' : 'The picture you see is what gets recorded: only camera and effects, never buttons. Microphone is off by default and asks permission when you record.'));
    group('Sound', row('Sound effects', toggle(!!state.sfx, (v) => actions.set('sfx', v))),
      row('Volume', range(0, 1, 0.05, state.sfxVolume ?? 0.6, (v) => actions.set('sfxVolume', v))),
      el('p', { class: 'note' }, 'Off by default. Synthesised in the browser, no files. Included in recordings while it is on. Use headphones so the microphone does not hear the speakers.'));
    const tag = el('input', { type: 'text', maxLength: 20, value: state.tagText, ariaLabel: 'Name tag text' });
    tag.addEventListener('input', () => actions.set('tagText', tag.value));
    group('Name tag', row('Show floating name tag', toggle(state.nameTag, (v) => actions.set('nameTag', v))), row('Text', tag),
      el('p', { class: 'note' }, 'Uses face detection (extra model download) to float your text above your head.'));
    const reset = el('button', { class: 'btn', type: 'button' }, 'Reset all settings');
    reset.addEventListener('click', () => { actions.resetAll(); renderSettings(); });
    f.appendChild(reset);
  }

  // ---- guide
  function renderGuide() {
    const box = $('guideList'); box.innerHTML = '';
    for (const g of GESTURES) {
      const uses = EFFECTS.filter((e) => e.triggers.includes(g.id)).map((e) => e.name);
      const it = el('div', { class: 'guide-item' }, `<b>${g.label}</b><span>${g.how}</span>${uses.length ? `<em>${uses.join(', ')}</em>` : ''}`);
      box.appendChild(it);
    }
  }

  return {
    renderAll() { renderPresets(); renderStrip(); if (!$('library').hidden) renderLibrary(); },
    syncLayout,
    renderStrip, renderPresets,
    showStart({ mode, msg } = {}) {
      $('start').hidden = false; $('studio').hidden = true;
      $('startBtn').hidden = mode === 'loading' || mode === 'error'; $('loadBar').hidden = mode !== 'loading';
      $('status').textContent = mode === 'error' ? '' : (msg || '');
      $('errorBox').hidden = mode !== 'error'; if (mode === 'error') $('errorMsg').textContent = msg;
    },
    showStudio() { $('start').hidden = true; $('studio').hidden = false; syncLayout(); },
    setStatus({ ok, text }) { $('statusDot').className = 'dot ' + (ok === true ? 'ok' : ''); readout.hands = text; paintReadout(); },
    setFps(v) { $('fpsPill').textContent = `${v} fps`; },
    showGesture(name) { readout.gesture = name.toLowerCase(); paintReadout(); clearTimeout(gestT); gestT = setTimeout(() => { readout.gesture = ''; paintReadout(); }, 1400); },
    setRecording(on, secs = 0) {
      $('recBtn').classList.toggle('on', on); $('recPill').hidden = !on; $('recBtn').setAttribute('aria-label', on ? 'Stop recording' : 'Record');
      const m = Math.floor(secs / 60), s = Math.floor(secs % 60); $('recTime').textContent = `${m}:${String(s).padStart(2, '0')}`;
    },
    setCountdown(n) { const c = $('countdown'); if (n == null) { c.hidden = true; return; } c.hidden = false; c.textContent = n; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; },
    toast(msg, ms = 3200) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms); },
    openSheet, closeSheets, refreshSettings() { if (!$('settings').hidden) renderSettings(); },
    setFlipVisible(v) { $('flipBtn').hidden = !v; },
  };
}
