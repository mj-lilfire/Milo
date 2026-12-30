// "Save plans to a file" and "Load plans from a file" of the Plan view: a panel over the picture.
// The format, the checks and what a load does are in plan-files-logic.js. Nothing is sent anywhere:
// a file is written by the browser, or its text is shown to be copied, and it is read on this page.

import { el, fill, fmtNum } from '../ui.js';
import { icon, segments } from '../glass.js';
import { option } from '../float.js';
import { handToBrowser, sizeText } from '../capture.js';
import { placeOf, SAVE_BLOCKED, SAVE_UNSURE } from '../share.js';
import * as L from './plan-logic.js';
import * as F from './plan-files-logic.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const when = (iso) => (iso ? `${L.fmtDateText(iso.slice(0, 10))}, ${iso.slice(11, 16)} UTC` : 'at a time the file does not say');

/**
 * createPlanFiles({ root, routes, peakOf, openRoute, canKeep, kept, getLimit, apply })
 *   routes: { id: route }; openRoute: the id of the route on screen; canKeep: this browser keeps plans of other routes
 *   kept(): { routeId: [{ name, plan }] } as they are now; getLimit(): the wind limit in use
 *   apply(result, { thresholdKmh }): carries a load out; returns an error text or null
 * Returns { open('save' | 'load', button), close() }.
 */
export function createPlanFiles({ root, routes, peakOf, openRoute, canKeep, kept, getLimit, apply }) {
  const place = placeOf(window);
  let from = null; // the button focus goes back to
  const routeName = (id) => { const r = routes[id]; return r ? `${peakOf(r)?.name ?? r.peakId}, ${L.shortName(r.name)}` : id; };
  const fine = (...children) => el('p', { class: 'fine' }, children);
  const title = el('h2', { class: 'fl-h', id: 'pl-file-h', tabindex: -1 });
  const body = el('div', { class: 'pl-file__body' });
  const panel = el('section', { class: 'glass-plate pl-file scroll', role: 'dialog', 'aria-labelledby': 'pl-file-h', hidden: true },
    el('div', { class: 'pl-file__head' }, title, el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Close', onClick: () => close() }, icon('close'))),
    body);
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  root.append(panel);

  // What stands behind the panel takes no presses and no focus while it is open.
  const others = (inert) => { for (const n of root.children) if (n !== panel) n.inert = inert; };
  function open(what, button) {
    from = button;
    if (what === 'save') showSave(); else showLoad();
    panel.hidden = false;
    others(true);
    panel.scrollTop = 0;
    title.focus({ preventScroll: true });
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    others(false);
    fill(body);
    from?.focus({ preventScroll: true });
  }

  /** A box with the text of a file, and a button that copies it. */
  function copyBox(text) {
    const area = el('textarea', { class: 'pl-file__text', readonly: true, rows: 5, spellcheck: 'false', 'aria-label': 'Text of the file' });
    area.value = text;
    area.addEventListener('focus', () => area.select());
    const said = el('p', { class: 'fine', role: 'status' });
    const copy = el('button', { type: 'button', class: 'glass-button', onClick: async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch { area.focus(); area.select(); try { ok = document.execCommand('copy'); } catch { /* said below */ } }
      said.textContent = ok ? 'Copied. Paste it into a text file, or into \u201cLoad plans from a file\u201d where you want the plans.' : 'Copying is blocked in this view. The text is selected: press Ctrl+C, or Cmd+C, or press and hold it.';
      if (!ok) { area.focus(); area.select(); }
    } }, 'Copy the text');
    return el('div', { class: 'pl-file__copy' }, area, copy, said);
  }

  // ---------- save ----------
  function showSave() {
    title.textContent = 'Save plans to a file';
    const all = kept(), ids = Object.keys(all).filter((id) => routes[id] && all[id].length);
    const flat = (list) => list.flatMap((id) => all[id].map((v) => ({ route: id, name: v.name, plan: v.plan })));
    let whole = false, names = true;
    const what = el('ul', { class: 'pl-list' }), people = el('p', { class: 'pl-file__people' }), out = el('div', {}), said = el('p', { class: 'fine', role: 'status' });
    const one = option('This route', plural(all[openRoute]?.length ?? 0, 'plan'), { onClick: () => { whole = false; draw(); } });
    const every = option('All routes', `${plural(flat(ids).length, 'plan')} on ${plural(ids.length, 'route')}`, { onClick: () => { whole = true; draw(); } });
    const leave = option('Leave names out', 'Also leaves out the notes you wrote', { onClick: () => { names = !names; draw(); } });
    const go = el('button', { type: 'button', class: 'glass-button-primary', 'data-save': 'plans', onClick: () => {
      const { text, name } = make();
      if (place.save === 'no') { fill(out, copyBox(text)); said.textContent = ''; out.querySelector('textarea').focus(); return; }
      const blob = new Blob([text], { type: 'application/json' });
      handToBrowser(blob, name);
      said.textContent = place.save === 'unsure' ? `${name}, ${sizeText(blob.size)}. ${SAVE_UNSURE} The text can be copied instead:` : `Saved to your downloads as ${name}, ${sizeText(blob.size)}.`;
      fill(out, place.save === 'unsure' && copyBox(text));
    } }, place.save === 'no' ? 'Show the text to copy' : 'Save the file');
    const chosen = () => (whole ? ids : [openRoute]);
    function make() {
      const savedAt = new Date().toISOString();
      return { text: F.plansFile(flat(chosen()), { savedAt, thresholdKmh: getLimit(), names, routeName }), name: F.plansFileName(whole ? null : openRoute, savedAt) };
    }
    function draw() {
      one.setAttribute('aria-pressed', String(!whole));
      every.setAttribute('aria-pressed', String(whole));
      leave.setAttribute('aria-pressed', String(!names));
      fill(what, chosen().map((id) => el('li', {}, el('strong', {}, `${routeName(id)}: `), all[id].map((v) => v.name).join(', '))));
      const n = F.namesIn(flat(chosen()));
      people.textContent = !names ? 'Team members are written as Member 1, Member 2. Names you gave the plans themselves stay in.'
        : n ? `The file will hold ${plural(n, 'name')} of team members as you entered ${n === 1 ? 'it' : 'them'}. Anyone who has the file can read ${n === 1 ? 'it' : 'them'}.`
          : 'No names of team members are entered. Notes on the nights go into the file as you wrote them.';
      fill(out);
      said.textContent = '';
    }
    fill(body,
      fine(F.VERDICT_NOTE),
      el('div', { class: 'opts', role: 'group', 'aria-label': 'Which plans' }, one, every),
      what, people, el('div', { class: 'opts' }, leave),
      place.save === 'no' && el('p', { class: 'pl-file__blocked' }, SAVE_BLOCKED, ' The text of the file can be copied instead.'),
      go, said, out,
      fine(canKeep ? `${F.PLACE_NOTE} ` : 'This browser does not keep plans here, so they are lost when the page closes. ', 'Nothing is sent anywhere.'));
    draw();
  }

  // ---------- load ----------
  function showLoad(message = null) {
    title.textContent = 'Load plans from a file';
    const said = el('p', { class: 'pl-file__said', role: 'alert' }, message);
    const read = (text) => {
      const r = F.readPlansFile(text, { routes, peakOf });
      if (!r.ok) { said.textContent = r.error; return; }
      showFound(r);
    };
    const input = el('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true, 'aria-label': 'Plan file to load' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      if (file.size > F.LIMITS.bytes) { said.textContent = `It is larger than ${F.LIMITS.bytes / 1e6} MB, far more than plans take. Nothing was loaded.`; return; }
      let text;
      try { text = await file.text(); } catch (err) { said.textContent = `The file could not be read (${err?.message ?? err}). Nothing was loaded.`; return; }
      if (!panel.hidden && input.isConnected) read(text);
    });
    const area = el('textarea', { class: 'pl-file__text', rows: 4, spellcheck: 'false', id: 'pl-file-paste' });
    const filePane = el('div', { class: 'pl-file__pane' }, el('button', { type: 'button', class: 'glass-button-primary', onClick: () => input.click() }, 'Choose a file'), input);
    const textPane = el('div', { class: 'pl-file__pane' }, el('label', { class: 'fine', for: 'pl-file-paste' }, 'The text of a plan file'), area,
      el('button', { type: 'button', class: 'glass-button-primary', onClick: () => read(area.value) }, 'Read the text'));
    const seg = segments([{ id: 'file', label: 'A file', pane: filePane }, { id: 'text', label: 'Copied text', pane: textPane }], { label: 'Where the plans come from', onChange: () => { said.textContent = ''; } });
    for (const b of seg.bar.children) { b.dataset.from = b.dataset.seg; delete b.dataset.seg; }
    seg.bar.classList.remove('glass-well-thin'); seg.bar.classList.add('seg--line');
    seg.show('file');
    if (message) said.textContent = message;
    fill(body, fine('You see what is in it first. Nothing you keep is replaced unless you say so. The file is read on this page and is not sent anywhere.'), seg.bar, filePane, textPane, said, fine(F.PLACE_NOTE));
  }

  /** What is in the file, and an answer for each plan. */
  function showFound(r) {
    const before = kept(), asIs = JSON.stringify(Object.entries(before).map(([id, l]) => [id, l.map((v) => [v.name, L.storedPlan(v.plan)])]));
    const items = F.loadChoices(r.plans, before);
    for (const it of items) if (!canKeep && it.route !== openRoute) { it.choices = ['skip']; it.choice = 'skip'; it.lost = true; }
    const limitDiffers = r.thresholdKmh !== null && r.thresholdKmh !== getLimit();
    let useLimit = false;
    const said = el('p', { class: 'pl-file__said', role: 'status' });
    const go = el('button', { type: 'button', class: 'glass-button-primary', 'data-load': 'plans', onClick: () => {
      const now = kept();
      if (JSON.stringify(Object.entries(now).map(([id, l]) => [id, l.map((v) => [v.name, L.storedPlan(v.plan)])])) !== asIs) { showFound(r); body.querySelector('.pl-file__said').textContent = 'The plans kept in this browser changed meanwhile. Answer again.'; return; }
      const result = F.applyChoices(items, now, { openRoute, label: routeName });
      if (!result.ok) { said.textContent = result.error; return; }
      const failed = apply(result, { thresholdKmh: useLimit ? r.thresholdKmh : null, refused: r.refused.length });
      if (failed) said.textContent = failed; else close();
    } });
    const words = (it, c) => {
      const old = before[it.route]?.[/^replace:/.test(c) ? Number(c.slice(8)) : it.clash]?.name;
      return { add: 'Add it', both: 'Keep both', skip: 'Skip it' }[c] ?? `Replace \u201c${old}\u201d`;
    };
    const rows = items.map((it) => {
      const buttons = it.choices.map((c) => option(words(it, c), null, { 'data-choice': c, onClick: () => { it.choice = c; draw(); } }));
      it.show = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.choice === it.choice)));
      const facts = [plural(it.plan.itinerary.length, 'night'), it.plan.startDate && `from ${L.fmtDateText(it.plan.startDate)}`].filter(Boolean).join(' ');
      return el('li', { class: 'pl-file__item', 'data-plan': it.name },
        el('p', {}, el('strong', {}, it.name), ` \u00b7 ${routeName(it.route)}`),
        fine(facts, it.problems ? `. ${plural(it.problems, 'entry needs', 'entries need')} attention before it can be simulated` : '', '.'),
        it.lost ? fine('It cannot be kept: this browser does not keep plans of other routes here. Open its route first.')
          : it.same ? fine('The same as the plan of this name you keep.')
            : it.clash !== null ? el('p', { class: 'pl-file__clash' }, 'You keep a different plan of this name.')
              : it.full ? el('p', { class: 'pl-file__clash' }, `This route already has ${L.MAX_VARIANTS} plans, the most that are kept.`) : null,
        el('div', { class: 'pl-file__choices', role: 'group', 'aria-label': `What to do with ${it.name}` }, buttons));
    });
    const limit = limitDiffers ? option(`Use its wind limit, ${fmtNum(r.thresholdKmh)} km/h`, Number.isFinite(getLimit()) ? `Yours is ${fmtNum(getLimit())} km/h` : 'You have none', { onClick: () => { useLimit = !useLimit; draw(); } }) : null;
    function draw() {
      for (const it of items) it.show();
      limit?.setAttribute('aria-pressed', String(useLimit));
      const n = items.filter((it) => it.choice && it.choice !== 'skip').length, open_ = items.filter((it) => !it.choice).length;
      const check = open_ ? null : F.applyChoices(items, before, { openRoute, label: routeName });
      go.textContent = n ? `Load ${plural(n, 'plan')}` : 'Load nothing';
      go.disabled = open_ > 0 || !n || !check.ok;
      said.textContent = open_ ? `${plural(open_, 'plan still needs', 'plans still need')} an answer.` : check.ok ? '' : check.error;
    }
    title.textContent = 'What is in the file';
    fill(body,
      fine(`${plural(r.plans.length + r.refused.length, 'plan')}, saved ${when(r.savedAt)}. A rehearsal: it gives no go/no-go verdict.`),
      rows.length ? el('ul', { class: 'pl-file__items' }, rows) : null,
      r.refused.length ? el('div', { class: 'pl-file__refused' }, el('h3', { class: 'fl-h' }, `${plural(r.refused.length, 'plan')} cannot be loaded`),
        el('ul', { class: 'pl-list' }, r.refused.map((x) => el('li', {}, el('strong', {}, `${x.name}: `), `${x.why}.`)))) : null,
      limit && rows.length ? el('div', { class: 'opts' }, limit) : null,
      said,
      el('div', { class: 'pl-acts' }, rows.length ? go : null, el('button', { type: 'button', class: 'glass-button', onClick: () => { showLoad(); title.focus({ preventScroll: true }); } }, 'Another file')));
    draw();
    panel.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  return { open, close };
}
