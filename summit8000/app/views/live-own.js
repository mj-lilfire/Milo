// "Team and turnaround" of the Live view: a panel where the user enters their own people, their
// oxygen and their turnaround in place of the sample. No field shows a suggested figure. The
// checks, and what stands in place of what, are in ../own-team.js.

import { mergeAlerts } from '../fit-alerts.js';
import { el, fill, fmtNum, fmtClock, fmtDate } from '../ui.js';
import { icon, segments } from '../glass.js';
import { option } from '../float.js';
import { handToBrowser, sizeText } from '../capture.js';
import { placeOf, SAVE_BLOCKED, SAVE_UNSURE } from '../share.js';
import { copyBox } from './plan-files.js';
import * as O from '../own-team.js';

const MIN_MS = 60000;
const shortName = (n) => String(n ?? '').replace(/\s*\(.*\)\s*$/, '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fine = (...c) => el('p', { class: 'fine' }, c);
const btn = (text, attrs = {}) => el('button', { type: 'button', ...attrs, class: attrs.class ?? 'glass-button' }, text);

/**
 * createOwnPanel({ root, route, tz, get, set, clock, routeName })
 *   tz: { label, utcOffsetMinutes } of the route; get(): { own, scenario }; set(own): keeps it, returns an error text or null
 *   clock(): { ms, real } of the page
 * Returns { open('turn' | 'team' | 'file', button), close(), clear() }.
 */
export function createOwnPanel({ root, route, tz, get, set, clock, routeName = () => null }) {
  const place = placeOf(window), off = tz.utcOffsetMinutes;
  let from = null, undo = null, tab = 'turn', said = '';
  const title = el('h2', { class: 'fl-h', id: 'live-own-h', tabindex: -1 }, 'Team and turnaround');
  const body = el('div', { class: 'pl-file__body' });
  const panel = el('section', { class: 'glass-plate pl-file live-own scroll', role: 'dialog', 'aria-labelledby': 'live-own-h', hidden: true },
    el('div', { class: 'pl-file__head' }, title, el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Close', onClick: () => close() }, icon('close'))), body);
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  root.append(panel);
  const others = (inert) => { for (const n of root.children) if (n !== panel) n.inert = inert; };

  function open(what, button) { from = button; said = ''; panel.hidden = false; others(true); show(what); panel.scrollTop = 0; title.focus({ preventScroll: true }); }
  function close() { if (panel.hidden) return; panel.hidden = true; others(false); fill(body); from?.focus({ preventScroll: true }); }

  // ---------- fields ----------
  let seq = 0;
  function field(text, input, { help = null, wide = false } = {}) {
    const id = `own-f${++seq}`;
    input.id = id;
    const h = help && el('span', { class: 'fine', id: `${id}-h` }, help);
    if (h) input.setAttribute('aria-describedby', `${id}-h`);
    return el('div', { class: ['field', wide && 'live-own__wide'] }, el('label', { for: id }, text), input, h);
  }
  const textIn = (name, value, max) => el('input', { type: 'text', name, value: value ?? '', maxlength: max, autocomplete: 'off' });
  const numIn = (name, value, attrs = {}) => el('input', { type: 'number', name, value: value ?? '', step: 'any', min: 0, inputmode: 'decimal', autocomplete: 'off', ...attrs });
  /** A date and a time in the route's own time. Both empty means none; one alone is a mistake. */
  function whenIn(name, iso, what) {
    const local = iso ? new Date(Date.parse(iso) + off * MIN_MS).toISOString() : '';
    const d = el('input', { type: 'date', name: `${name}-date`, value: local.slice(0, 10), min: '2000-01-01', max: '2199-12-31' });
    const t = el('input', { type: 'time', name: `${name}-time`, value: local.slice(11, 16) });
    return {
      nodes: [field(`${what}, date`, d), field(`${what}, time (${tz.label})`, t)],
      read() {
        if (!d.value && !t.value && !d.validity.badInput && !t.validity.badInput) return null;
        if (!d.value || !t.value) throw new O.NotUsable(`${what} needs both a date and a time.`, d.value ? `${name}-time` : `${name}-date`);
        const ms = Date.parse(`${d.value}T${t.value.slice(0, 5)}:00Z`) - off * MIN_MS;
        if (!Number.isFinite(ms)) throw new O.NotUsable(`${what} is not a date and time.`, `${name}-date`);
        return new Date(ms).toISOString();
      },
    };
  }
  const number = (input, what) => {
    if (input.validity.badInput) throw new O.NotUsable(`${what} is not a number.`, input.name);
    return input.value.trim() === '' ? null : Number(input.value);
  };
  const placeIn = (name, value, first, more = []) => {
    const s = el('select', { name }, el('option', { value: '' }, first), more.map(([v, t]) => el('option', { value: v }, t)), route.waypoints.map((w) => el('option', { value: w.id }, shortName(w.name))));
    s.value = value ?? '';
    return s;
  };
  /** Runs the form's own reading and saving; what is wrong is said and its field gets the focus. */
  function submit(form, status, fn) {
    for (const n of form.querySelectorAll('[aria-invalid]')) n.removeAttribute('aria-invalid');
    try { fn(); } catch (err) {
      if (!(err instanceof O.NotUsable)) throw err;
      status.textContent = `Not saved. ${err.message}`;
      const f = err.at ?? (err.field && (form.querySelector(`[name="${err.field}"]`) ?? form.querySelector(`[name^="${err.field}"]`)));
      if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); }
    }
  }
  /** Keeps the change, and what was there before for one Undo. */
  function keep(own, words, { undoable = false } = {}) {
    undo = undoable ? get().own : null;
    const err = set(own);
    said = `${words}${err ? ` ${err}` : ''}`;
  }

  // ---------- the panel ----------
  function show(what, more = null) {
    tab = what;
    title.textContent = 'Team and turnaround';
    const { own, scenario } = get(), mix = O.teamMix(scenario);
    const seg = segments([{ id: 'turn', label: 'Turnaround', pane: el('i') }, { id: 'team', label: `Team \u00b7 ${scenario.team.length}`, pane: el('i') }, { id: 'file', label: 'File', pane: el('i') }], { label: 'Parts of the panel', onChange: (id) => { if (id !== tab) { said = ''; show(id); body.querySelector(`[data-own="${id}"]`)?.focus(); } } });
    for (const b of seg.bar.children) { b.dataset.own = b.dataset.seg; delete b.dataset.seg; }
    seg.bar.classList.remove('glass-well-thin'); seg.bar.classList.add('seg--line');
    seg.show(what);
    const mine = O.touched(own);
    fill(body, seg.bar,
      el('p', { class: 'pl-file__said', role: 'status' }, said),
      undo && btn('Undo', { 'data-own-undo': '', onClick: () => { const back = undo; undo = null; const err = set(back); said = `Your entries are back.${err ? ` ${err}` : ''}`; show(tab); title.focus({ preventScroll: true }); } }),
      more ?? (what === 'turn' ? turnForm(own) : what === 'team' ? teamList(own, scenario, mix) : filePart(own)),
      mine && !more && el('div', { class: 'pl-acts fl-rule' }, btn('Clear and go back to the sample', { onClick: () => clear() })),
      fine(O.KEPT_NOTE));
  }
  function clear() {
    const { own } = get();
    keep({ ...own, members: [], removed: [], push: null, clock: 'scenario' }, 'Your team and turnaround are cleared and the sample is back. Your log entries stay.', { undoable: true });
    show(tab);
    body.querySelector('[data-own-undo]')?.focus();
  }

  // ---------- turnaround ----------
  function turnForm(own) {
    const p = own.push ?? {};
    const turn = whenIn('turnaroundAt', p.turnaroundAt, 'Turnaround'), start = whenIn('startAt', p.startAt, 'Planned start');
    const where = placeIn('place', p.place, 'Not said', [['anywhere', 'Wherever the team is']]), by = textIn('setBy', p.setBy, O.OWN_LIMITS.name);
    const startPlace = placeIn('startPlace', p.startPlace, 'Choose a place'), target = placeIn('target', p.target, 'Choose a place'), hours = numIn('plannedHours', p.plannedHours);
    const status = el('p', { class: 'pl-file__said', role: 'alert' });
    const form = el('form', { class: 'live-own__form', novalidate: true },
      fine('Your own figures. The tool suggests none, and gives no go/no-go verdict.'),
      el('div', { class: 'live-own__grid' }, turn.nodes, field('Where it applies', where, { wide: true }), field('Set by', by, { wide: true, help: 'When you save, the time on the clock is kept with it.' })),
      el('h3', { class: 'fl-h fl-rule' }, 'For arrival times'),
      fine('Arrival times are worked out only when all of these and the turnaround time are entered, and only for people with a tracker position.'),
      el('div', { class: 'live-own__grid' }, start.nodes, field('Start from', startPlace), field('Target', target), field('Planned hours from start to target', hours, { wide: true })),
      status, el('button', { type: 'submit', class: 'glass-button-primary' }, 'Save'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit(form, status, () => {
        const at = clock(), t = turn.read(), same = own.push && own.push.turnaroundAt === t && own.push.setBy === by.value.trim() && own.push.place === (where.value || null);
        const push = O.checkPush({ turnaroundAt: t, place: where.value, setBy: by.value, setAt: same ? own.push.setAt : new Date(at.ms).toISOString(), setClock: same ? own.push.setClock : at.real ? 'real' : 'scenario',
          startAt: start.read(), startPlace: startPlace.value, target: target.value, plannedHours: number(hours, 'The planned hours') }, route);
        keep({ ...get().own, push }, push ? (push.turnaroundAt ? 'Saved.' : 'Saved. No turnaround time is entered.') : 'Nothing is entered, so nothing is saved.');
        show('turn');
        title.focus({ preventScroll: true });
      });
    });
    return form;
  }

  // ---------- team ----------
  const statusText = (m) => (m.status === 'holding' ? `Holding at ${shortName(route.waypoints.find((w) => w.id === m.holdingAt)?.name)}` : m.status === 'down' ? 'Going down' : 'Climbing');
  function teamList(own, scenario, mix) {
    const samples = scenario.team.filter((m) => !m.entered);
    const takeOut = (id, name) => { keep({ ...get().own, removed: [...new Set([...get().own.removed, ...id])] }, `${name} taken out.`, { undoable: true }); show('team'); title.focus({ preventScroll: true }); };
    return el('div', { class: 'live-own__form' },
      mix.entered ? el('p', { class: 'live-own__mix' }, mix.sample ? `A mix: ${mix.entered} entered by you, ${mix.sample} still sample.` : 'All of the team is entered by you.') : fine('All of the team is sample. Add your own people, or put one in place of a sample person.'),
      el('div', { class: 'pl-acts' }, btn('Add a person', { class: 'glass-button-primary', onClick: () => edit(null) }), samples.length > 0 && btn('Take out all sample people', { onClick: () => takeOut(samples.map((m) => m.id), 'All sample people are') })),
      scenario.team.length ? el('ul', { class: 'live-own__list' }, scenario.team.map((m) => el('li', { 'data-person': m.id },
        el('p', {}, el('strong', {}, `${m.number} \u00b7 ${m.name}`), ` \u00b7 ${[m.role, statusText(m)].filter(Boolean).join(', ')}`),
        el('p', { class: m.entered ? 'fine' : 'live-own__sample' }, m.entered ? 'Entered by you' : 'Sample'),
        el('div', { class: 'pl-acts' }, m.entered
          ? [btn('Change', { 'aria-label': `Change ${m.name}`, onClick: () => edit(own.members.find((x) => x.id === m.id)) }),
            btn('Take out', { 'aria-label': `Take out ${m.name}`, onClick: () => { keep({ ...get().own, members: get().own.members.filter((x) => x.id !== m.id), removed: [...get().own.removed, ...(own.members.find((x) => x.id === m.id)?.replaces ? [own.members.find((x) => x.id === m.id).replaces] : [])] }, `${m.name} is taken out.`, { undoable: true }); show('team'); title.focus({ preventScroll: true }); } })]
          : [btn('Replace', { 'aria-label': `Replace ${m.name} with your own person`, onClick: () => edit(null, m) }), btn('Take out', { 'aria-label': `Take out ${m.name}`, onClick: () => takeOut([m.id], `${m.name} is`) })])))) : fine('Nobody is in the team.'));
  }

  /** The form of one person. at: the sample person whose place they take; none of the sample's figures are carried over. */
  function edit(m, at = null) {
    const { own, scenario } = get(), ox = m?.oxygen ?? null;
    const name = textIn('name', m?.name, O.OWN_LIMITS.name), role = textIn('role', m?.role, O.OWN_LIMITS.role);
    const num = numIn('number', m?.number ?? at?.number ?? O.freeNumber(scenario.team), { step: 1, min: 1, max: 99, inputmode: 'numeric' });
    const status = el('select', { name: 'status' }, el('option', { value: '' }, 'Choose'), O.STATUSES.map((s) => el('option', { value: s.id }, s.label)));
    status.value = m?.status ?? '';
    const holding = placeIn('holdingAt', m?.holdingAt, 'Choose a place'), holdField = field('Holding at', holding);
    const none = option('Climbs without bottled oxygen', null, { onClick: () => { without = !without; sync(); } });
    let without = ox?.none === true;
    const bottles = numIn('bottles', ox?.bottles, { step: 1, min: 1, inputmode: 'numeric' }), each = numIn('litresEach', ox?.litresEach), flow = numIn('flowLpm', ox?.flowLpm), on = whenIn('startedAt', ox?.startedAt, 'Turned on');
    const size = numIn('sizeL', ox?.sizeL), full = numIn('fullBar', ox?.fullBar);
    // The unit of the bottles and of a new reading. Changing it converts nothing: what was typed in the other one is kept as it is.
    let unit = ox?.unit === 'bar' ? 'bar' : ox ? 'litres' : null;
    const units = ['litres', 'bar'].map((u) => option(u === 'bar' ? 'Bar' : 'Litres', u === 'bar' ? 'From a gauge' : 'Litres of gas', { 'data-unit': u, onClick: () => { unit = u; sync(); } }));
    const inLitres = field('Litres of gas in a full bottle', each), inBar = el('div', { class: 'live-own__grid live-own__wide' }, field('Bottle size, litres of water', size, { help: 'The volume marked on the bottle.' }), field('Full pressure, bar', full));
    const sum = el('p', { class: 'fine live-own__wide', 'aria-live': 'polite' }), other = el('p', { class: 'fine live-own__wide' });
    const val = (n) => (n.value.trim() === '' || !Number.isFinite(Number(n.value)) ? null : Number(n.value));
    const showSum = () => {
      const s1 = val(size), p1 = val(full);
      sum.textContent = unit === 'bar' && s1 > 0 && p1 > 0 ? `${one(s1)} L \u00d7 ${one(p1)} bar = about ${one(s1 * p1)} L (${one(p1)} bar) in a full bottle.` : '';
      const kept = unit === 'bar' ? [val(each) !== null && `${one(val(each))} L in a full bottle`] : [val(size) !== null && `size ${one(val(size))} L`, val(full) !== null && `full pressure ${one(val(full))} bar`];
      const rest = [...kept, (() => { const n = rows.filter((r) => r.unit !== unit).length; return n ? plural(n, 'reading') : false; })()].filter(Boolean);
      other.textContent = unit && rest.length ? `Kept as entered in ${unit === 'bar' ? 'litres' : 'bar'}: ${rest.join(', ')}.` : '';
    };
    for (const n of [each, size, full]) n.addEventListener('input', () => showSum());
    const readings = el('div', { class: 'live-own__readings' }), rows = [];
    const addReading = (r = null, focus = false) => {
      const kind = r?.unit ?? unit, w = whenIn('readings', r?.time, 'Reading');
      const litres = numIn('readings-litres', r?.litres), bar = numIn('readings-bar', r?.bar), fullLeft = numIn('readings-full', r?.fullLeft, { step: 1, inputmode: 'numeric' });
      // Asked only when a reading is higher than the one before; the answer is kept with the reading.
      const said2 = { changed: r?.changed === true, added: r?.added === true };
      const asks = { changed: option('Yes, the bottle was changed before this reading', null, { hidden: !said2.changed, onClick: () => flip('changed') }), added: option('Yes, they got another bottle before this reading', null, { hidden: !said2.added, onClick: () => flip('added') }) };
      const flip = (k) => { said2[k] = !said2[k]; mark(); }, mark = () => { for (const k of Object.keys(asks)) asks[k].setAttribute('aria-pressed', String(said2[k])); };
      mark();
      const row = { unit: kind, asks, read: () => {
        const time = w.read(), a = kind === 'bar' ? number(bar, 'A gauge reading') : number(litres, 'A reading'), b = kind === 'bar' ? number(fullLeft, 'The number of full bottles left') : null;
        if (time === null && a === null && b === null) return null;
        return { time, unit: kind, ...(kind === 'bar' ? { bar: a, fullLeft: b } : { litres: a }), ...(said2.changed ? { changed: true } : {}), ...(said2.added ? { added: true } : {}) };
      } };
      row.node = el('div', { class: 'live-own__reading', role: 'group', 'aria-label': `Reading in ${kind}`, 'data-reading': kind },
        el('div', { class: 'live-own__grid' }, w.nodes, kind === 'bar' ? [field('On this bottle, bar', bar), field('Full bottles left, this one not counted', fullLeft)] : field('Litres left, all bottles', litres), asks.changed, asks.added,
          btn('Remove', { 'aria-label': 'Remove this reading', onClick: () => { rows.splice(rows.indexOf(row), 1); row.node.remove(); showSum(); more.focus(); } })));
      row.main = kind === 'bar' ? bar : litres;
      rows.push(row); readings.append(row.node);
      if (focus) row.node.querySelector('input').focus();
      showSum();
    };
    const more = btn('Add a reading', { onClick: () => addReading(null, true) });
    for (const r of ox?.readings ?? []) addReading(r);
    const byUnit = el('div', { class: 'live-own__form' },
      el('div', { class: 'live-own__grid' }, field('Number of bottles', bottles), inLitres, inBar, sum, other, field('Flow, litres a minute', flow, { wide: true }), on.nodes), readings, more,
      fine('What is left is worked out from the flow and the latest reading, or from full bottles and the time they were turned on. Whatever is missing stays a dash.'), fine(O.GAUGE_NOTE));
    const oxBox = el('div', { class: 'live-own__form' }, el('p', { class: 'fine', id: 'own-unit' }, 'Enter bottles and readings in'), el('div', { class: 'opts', role: 'group', 'aria-labelledby': 'own-unit' }, units), byUnit);
    const sync = () => { holdField.hidden = status.value !== 'holding'; oxBox.hidden = without; none.setAttribute('aria-pressed', String(without));
      byUnit.hidden = unit === null; inLitres.hidden = unit !== 'litres'; inBar.hidden = unit !== 'bar'; byUnit.lastElementChild.hidden = unit !== 'bar' && !rows.some((r) => r.unit === 'bar');
      for (const u of units) u.setAttribute('aria-pressed', String(u.dataset.unit === unit));
      showSum(); };
    status.addEventListener('change', sync);
    const wrong = el('p', { class: 'pl-file__said', role: 'alert' });
    const form = el('form', { class: 'live-own__form', novalidate: true },
      at ? fine(`Takes the place of the sample person \u201c${at.name}\u201d. None of the sample\u2019s figures are carried over.`) : null,
      el('div', { class: 'live-own__grid' }, field('Name', name), field('Number on the map', num), field('Role', role), field('Doing now', status), holdField),
      el('h3', { class: 'fl-h fl-rule' }, 'Oxygen'), none, oxBox, wrong,
      el('div', { class: 'pl-acts' }, el('button', { type: 'submit', class: 'glass-button-primary' }, 'Save this person'), btn('Cancel', { onClick: () => { said = ''; show('team'); title.focus({ preventScroll: true }); } })));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit(form, wrong, () => {
        const now = get().own;
        const given = without ? [] : rows.map((r) => { try { return [r, r.read()]; } catch (err) { err.at = [...r.node.querySelectorAll('input')].find((n) => n.name === err.field); throw err; } }).filter(([, v]) => v);
        const check = (raw) => { try { return O.checkMember(raw, route); } catch (err) { const r = given[err.row]?.[0]; if (r) { if (err.ask) r.asks[err.ask].hidden = false; err.at = err.ask ? r.asks[err.ask] : r.main; } throw err; } };
        const next = check({
          id: m?.id ?? O.newId(now, get().scenario.fixes ?? {}), replaces: m?.replaces ?? at?.id ?? null, name: name.value, role: role.value, number: number(num, 'The number'), status: status.value || null, holdingAt: holding.value,
          oxygen: without ? { none: true } : { bottles: number(bottles, 'The number of bottles'), litresEach: number(each, 'The gas in a full bottle'), unit: unit ?? 'litres', sizeL: number(size, 'The bottle size'), fullBar: number(full, 'The full pressure'), flowLpm: number(flow, 'The flow'), startedAt: on.read(), readings: given.map(([, v]) => v) },
        });
        if (get().scenario.team.some((x) => x.number === next.number && x.id !== next.id && x.id !== next.replaces)) throw new O.NotUsable(`Number ${next.number} is taken by someone in the team.`, 'number');
        if (!m && now.members.length >= O.OWN_LIMITS.members) throw new O.NotUsable(`At most ${O.OWN_LIMITS.members} people are kept.`);
        keep({ ...now, members: m ? now.members.map((x) => (x.id === m.id ? next : x)) : [...now.members, next] }, `${next.name} is saved.`);
        show('team');
        title.focus({ preventScroll: true });
      });
    });
    sync();
    show('team', form);
    title.textContent = m ? `Change ${m.name}` : at ? `In place of ${at.name}` : 'Add a person';
    name.focus({ preventScroll: true });
  }

  // ---------- file ----------
  function filePart(own) {
    let names = true;
    const has = own.members.length || own.push || own.log.length, people = el('p', { class: 'pl-file__people' }), out = el('div', {}), done = el('p', { class: 'fine', role: 'status' });
    const leave = option('Leave names out', 'Also leaves out roles and the log', { onClick: () => { names = !names; draw(); } });
    const draw = () => {
      leave.setAttribute('aria-pressed', String(!names));
      people.textContent = names ? `The file will hold ${plural(own.members.length, 'name')} of people and ${plural(own.log.length, 'log entry', 'log entries')} as you entered them. Anyone who has the file can read them.` : 'People are written as Member 1, Member 2. The log stays out.';
      fill(out); done.textContent = '';
    };
    const save = btn(place.save === 'no' ? 'Show the text to copy' : 'Save this expedition to a file', { class: 'glass-button-primary', 'data-save': 'expedition', onClick: () => {
      const savedAt = new Date().toISOString(), text = O.ownFile(own, route, { savedAt, names }), file = `summit8000-expedition-${route.id}-${savedAt.slice(0, 10)}.json`;
      if (place.save !== 'no') {
        const blob = new Blob([text], { type: 'application/json' });
        handToBrowser(blob, file);
        done.textContent = place.save === 'unsure' ? `${file}, ${sizeText(blob.size)}. ${SAVE_UNSURE} The text can be copied instead:` : `Saved to your downloads as ${file}, ${sizeText(blob.size)}.`;
      }
      fill(out, place.save !== 'yes' && copyBox(text, '\u201cCopied text\u201d here'));
    } });
    const input = el('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true, 'aria-label': 'Expedition file to load' }), wrong = el('p', { class: 'pl-file__said', role: 'alert' });
    const read = (text) => {
      const r = O.readOwnFile(text, route, { routeName });
      if (!r.ok) { wrong.textContent = r.error; return; }
      const o = r.own, bits = [plural(o.members.length, 'person', 'people'), o.push?.turnaroundAt ? 'a turnaround time' : 'no turnaround time', plural(o.log.length, 'log entry', 'log entries')].join(', ');
      show('file', el('div', { class: 'live-own__form' }, el('h3', { class: 'fl-h' }, 'What is in the file'), el('p', {}, `${bits}${r.savedAt ? `, saved ${fmtDate(r.savedAt, 0)} ${fmtClock(r.savedAt, 0)} UTC` : ''}.`),
        o.members.length ? fine(o.members.map((m) => `${m.number} \u00b7 ${m.name}`).join(', ')) : null,
        fine('Loading it puts its team and turnaround in place of what is here. Its log entries are added to yours. One Undo puts everything back.'),
        el('div', { class: 'pl-acts' }, btn('Load it', { class: 'glass-button-primary', 'data-load': 'expedition', onClick: () => {
          const now = get().own, key = O.logKey, have = new Set(now.log.map(key));
          keep({ ...now, members: o.members, removed: o.removed, push: o.push, alerts: mergeAlerts(o.alerts, now.alerts), log: [...now.log, ...o.log.filter((e) => !have.has(key(e)))].slice(0, O.OWN_LIMITS.log) }, 'Loaded from the file.', { undoable: true });
          show('team'); title.focus({ preventScroll: true });
        } }), btn('Do not load it', { onClick: () => { said = ''; show('file'); title.focus({ preventScroll: true }); } }))));
      title.focus({ preventScroll: true });
    };
    input.addEventListener('change', async () => {
      const f = input.files?.[0]; input.value = '';
      if (!f) return;
      if (f.size > O.OWN_LIMITS.bytes) { wrong.textContent = `It is larger than ${O.OWN_LIMITS.bytes / 1e6} MB. Nothing was loaded.`; return; }
      let text;
      try { text = await f.text(); } catch (err) { wrong.textContent = `The file could not be read (${err?.message ?? err}). Nothing was loaded.`; return; }
      if (input.isConnected) read(text);
    });
    const area = el('textarea', { class: 'pl-file__text', rows: 3, spellcheck: 'false', id: 'own-paste' });
    draw();
    return el('div', { class: 'live-own__form' },
      el('h3', { class: 'fl-h' }, 'Save'), has ? [people, el('div', { class: 'opts' }, leave), place.save === 'no' && el('p', { class: 'pl-file__blocked' }, SAVE_BLOCKED, ' The text of the file can be copied instead.'), save, done, out] : fine('Nothing of your own is entered on this route yet.'),
      el('h3', { class: 'fl-h fl-rule' }, 'Load'), fine('You see what is in it first. The file is read on this page and is not sent anywhere.'),
      el('div', { class: 'pl-acts' }, btn('Choose an expedition file', { onClick: () => input.click() })), input,
      el('details', { class: 'limits' }, el('summary', {}, 'Copied text'), el('label', { class: 'fine', for: 'own-paste' }, 'The text of an expedition file'), area, btn('Read the text', { onClick: () => read(area.value) })), wrong);
  }

  return { open, close, clear, get isOpen() { return !panel.hidden; } };
}

/** "Set by Anna, 14:20 (scenario clock)" for the turnaround in use. */
export function setByText(push, clockAt) {
  if (!push?.setAt) return null;
  return `Set by ${push.setBy || 'you'}, ${clockAt(push.setAt)} (${push.setClock === 'real' ? 'real time' : 'scenario clock'}).`;
}
const one = (v) => fmtNum(v, Number.isInteger(v) ? 0 : 1);
/** A reading in the unit it was entered in, with the litres it stands for: "180 bar on the bottle in use and 1 full bottle, about 1,920 L". */
export function readingText(r) {
  if (r.unit !== 'bar') return `${one(r.litres)} L`;
  const full = r.fullLeft ? ` and ${plural(r.fullLeft, 'full bottle')}` : ' and no full bottle besides';
  return `${one(r.bar)} bar on the bottle in use${full}${r.asLitres === null || r.asLitres === undefined ? '' : `, about ${one(r.asLitres)} L`}`;
}
/** The sum behind a figure that rests on bar, so that it can be checked by hand. */
export function sumText(ox) {
  if (ox.sizeL === null) return null;
  const r = ox.lastReading;
  if (r?.unit === 'bar') return r.fullLeft ? `${one(ox.sizeL)} L \u00d7 (${one(r.bar)} + ${r.fullLeft} \u00d7 ${one(ox.fullBar)}) bar = ${one(r.asLitres)} L at the reading.` : `${one(ox.sizeL)} L \u00d7 ${one(r.bar)} bar = ${one(r.asLitres)} L at the reading.`;
  return ox.unit === 'bar' && !r && ox.supply !== null ? `${ox.bottles} \u00d7 ${one(ox.sizeL)} L \u00d7 ${one(ox.fullBar)} bar = ${one(ox.supply)} L when full.` : null;
}
