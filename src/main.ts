// Boot (SPEC §8). The page shell paints first; MapLibre is loaded afterwards via dynamic import.
import { BACKEND_READY, POLICY, SITE_URL } from './config';
import { pinShareText, whatsappUrl } from './html-vars';
import { liveCounts, renderLiveCounts } from './live-counts';
import { fetchBoards, fetchPins } from './api';
import { loadLocalities, nearestIn, nearestLocality } from './localities';
import { applyFilters, DEFAULT_FILTERS, type Filters } from './filters';
import { readUrlState, writeUrlState } from './state';
import { setupFiltersDialog } from './ui/filters-dialog';
import { setupListView } from './ui/list-view';
import { setupStats } from './ui/stats';
import { setupReport } from './ui/report';
import { hasSeenWelcome, markWelcomeSeen, saveEditToken } from './tokens';
import { $dialog, closeDialog, openDialog, wireDialogs } from './ui/dialog';
import { toast } from './ui/toast';
import { guardNumberInputsFromWheel } from './ui/number-inputs';
import { setupRentForm } from './forms/rent-pin';
import { setupPinCard } from './ui/pin-card';
import { setupToletForm } from './forms/tolet';
import { setupBoardCard } from './ui/board-card';
import { inGuwahati } from '../supabase/functions/_shared/rules';
import type { MapView } from './map';
import type { Locality, PublicBoard, PublicPin } from './types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const state = {
  pins: [] as PublicPin[],
  boards: [] as PublicBoard[],
  /** What the centre pin is being placed for: your rent, or a To-Let board you photographed. */
  placing: 'rent' as 'rent' | 'tolet',
  map: null as MapView | null,
  draft: null as { lat: number; lng: number } | null,
  /** Filters, Map/List and the monsoon layer, mirrored in the URL (NEXT-PHASES §4.3). */
  url: readUrlState(),
  /** Locality names by slug (public/localities.json), for the list view. */
  names: new Map<string, string>(),
  localities: [] as Locality[],
  /** The last applyFilters() result, so nothing filters the same pins twice. */
  visible: [] as PublicPin[],
  /** Illustrative DEMO pins shown next to the real ones (VITE_DEMO_SHOWCASE), 0 when off. */
  showcase: 0,
};

/** Demo fixture ids (src/demo) start with this; real ids are UUIDs. */
const isDemoPin = (p: PublicPin): boolean => p.id.startsWith('demo-');

const isDemo = (): boolean => Boolean(document.getElementById('demo-banner'));
const localityLabel = (slug: string | null): string => (slug && state.names.get(slug)) || '';
let list: ReturnType<typeof setupListView> | null = null;
let filtersUi: ReturnType<typeof setupFiltersDialog> | null = null;

function setStatus(text: string | null): void {
  const el = $('map-status');
  el.textContent = text ?? '';
  el.hidden = !text;
}

/** Draws the filtered rents on the map (pins + monsoon heatmap) and in the list. */
function renderPins(): void {
  const f = state.url.filters;
  const visible = applyFilters(state.pins, f);
  state.visible = visible;
  state.map?.setPins(visible);
  // The heatmap is a second copy of the data; only send it while it's on (setWater sends it).
  if (state.url.water) state.map?.setWaterPins(heatPins());
  state.map?.setBoards(f.boards ? state.boards : []);
  const n = visible.length;
  const total = state.pins.length;
  const what = isDemo() ? 'DEMO pin' : 'rent';
  const s = (k: number) => (k === 1 ? '' : 's');
  $('pin-count').textContent = !total
    ? ''
    : state.showcase
      ? showcaseCount(visible)
      : n === total
        ? `${n.toLocaleString('en-IN')} ${what}${s(n)}${isDemo() ? '' : ' pinned'}`
        : `${n.toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')} ${what}s shown`;
  list?.setPins(visible, n === total ? '' : ` (of ${total.toLocaleString('en-IN')}, filtered)`);
  list?.setBoards(f.boards ? state.boards : []);
  filtersUi?.sync(n);
  // Rents exist but the filters hide them all (not when rents are switched off on purpose).
  $('map-empty').hidden = !(total > 0 && n === 0 && f.rents);
}

/** Real rents and DEMO examples counted apart, so a demo pin is never counted as a rent. */
function showcaseCount(visible: PublicPin[]): string {
  const demoShown = visible.filter(isDemoPin).length;
  const real = visible.length - demoShown;
  const realTotal = state.pins.length - state.showcase;
  const rents =
    real === realTotal
      ? `${real.toLocaleString('en-IN')} rent${real === 1 ? '' : 's'} pinned`
      : `${real.toLocaleString('en-IN')} of ${realTotal.toLocaleString('en-IN')} rents shown`;
  return demoShown ? `${rents} + ${demoShown} DEMO` : rents; // short: shares a row with the map hint
}

/** The monsoon heatmap has no per-pin label, so it never includes DEMO examples next to real rents. */
const heatPins = (): PublicPin[] =>
  state.showcase ? state.visible.filter((p) => !isDemoPin(p)) : state.visible;

function setFilters(f: Filters): void {
  state.url.filters = f;
  writeUrlState(state.url);
  renderPins();
}

function setView(view: 'map' | 'list'): void {
  state.url.view = view;
  writeUrlState(state.url);
  document.body.classList.toggle('view-list', view === 'list');
  $('btn-view-map').setAttribute('aria-pressed', String(view === 'map'));
  $('btn-view-list').setAttribute('aria-pressed', String(view === 'list'));
  list?.show(view === 'list');
  if (view === 'map') state.map?.resize();
}

function setWater(on: boolean): void {
  state.url.water = on;
  writeUrlState(state.url);
  $('btn-water').setAttribute('aria-pressed', String(on));
  $('water-legend').hidden = !on;
  if (on) state.map?.setWaterPins(heatPins());
  state.map?.showWater(on);
}

// ---------- adding a pin ----------
// Desktop (mouse): click any empty spot on the map. Phone/keyboard: "Pin your rent" shows a
// fixed pin at the map centre; move the map under it and press "Use this spot".
const hasMouse = (): boolean => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
let canAdd = BACKEND_READY;

function syncAddUi(): void {
  const placing = !$('placement-banner').hidden;
  $('map-hint').hidden = !canAdd || placing || !hasMouse();
  for (const id of ['btn-add', 'btn-add-top', 'btn-tolet', 'btn-tolet-top'])
    $(id).hidden = placing || !canAdd;
  $('map').classList.toggle('can-add', canAdd && hasMouse() && !placing);
}

const PLACEMENT_TEXT = {
  rent: `<strong>Move the map until the pin is on your home.</strong> A nearby spot is fine. We round it to about ${POLICY.pinRoundingM} m.`,
  tolet: '<strong>Move the map until the pin is on the board.</strong> Then press "Use this spot".',
};

function startPlacement(
  at?: { lat: number; lng: number } | null,
  purpose: 'rent' | 'tolet' = 'rent',
): void {
  if (!state.map) return;
  if (state.url.view === 'list') setView('map'); // you place a pin on the map
  state.placing = purpose;
  $('placement-text').innerHTML = PLACEMENT_TEXT[purpose];
  // Street level, so the pin can be lined up with a road (the city view is too coarse).
  const c = at ?? state.map.getCenter();
  state.map.focus(c.lat, c.lng, at ? 16 : 15);
  state.draft = null;
  state.map.setDraft(null); // the centre pin stands in for it
  $('placement-banner').hidden = false;
  $('crosshair').hidden = false;
  document.body.classList.add('is-placing');
  state.map.setPlacing(true);
  syncAddUi();
  $<HTMLButtonElement>('placement-use').focus();
}

function stopPlacement(): void {
  $('placement-banner').hidden = true;
  $('crosshair').hidden = true;
  document.body.classList.remove('is-placing');
  state.map?.setPlacing(false);
  syncAddUi();
}

async function boot(): Promise<void> {
  wireDialogs();
  guardNumberInputsFromWheel();

  async function pickSpot({ lat, lng }: { lat: number; lng: number }): Promise<void> {
    if (!inGuwahati(lat, lng)) {
      toast('That spot is outside Guwahati. Only Guwahati pins are accepted for now.', 'error');
      return;
    }
    stopPlacement();
    if (state.placing === 'tolet') {
      toletForm.resume({ lat, lng });
      return;
    }
    state.draft = { lat, lng };
    state.map?.setDraft(state.draft);
    rentForm.open(state.draft, await nearestLocality(lat, lng));
  }

  const rentForm = setupRentForm({
    onSubmitted(result) {
      saveEditToken(result.id, result.editToken);
      state.pins = [result.pin, ...state.pins.filter((p) => p.id !== result.id)];
      state.draft = null;
      state.map?.setDraft(null);
      renderPins();
      state.map?.select(result.id);
      const wa = $<HTMLAnchorElement>('share-whatsapp');
      wa.href = whatsappUrl(pinShareText(SITE_URL));
      openDialog($dialog('dlg-shared'));
    },
    onUpdated(pin) {
      const i = state.pins.findIndex((p) => p.id === pin.id);
      if (i >= 0) state.pins[i] = Object.assign(state.pins[i], pin);
      renderPins();
      state.map?.select(pin.id);
      toast('Saved. Thanks for keeping it up to date.');
    },
    onMoveRequested() {
      startPlacement(state.draft ?? undefined);
    },
  });

  const toletForm = setupToletForm({
    pickOnMap(near) {
      startPlacement(near, 'tolet');
    },
    onUploaded() {
      // Nothing to draw yet: boards appear only after review.
    },
  });
  const boardCard = setupBoardCard();
  $dialog('dlg-board').addEventListener('close', () => state.map?.selectBoard(null));

  const report = setupReport();
  const pinCard = setupPinCard({
    onEdit(pin, token) {
      rentForm.edit(pin, token, localityLabel(pin.locality_slug) || null);
    },
    onReport(pin, trigger) {
      report.open(pin.id, trigger);
    },
    onDeleted(id) {
      state.pins = state.pins.filter((p) => p.id !== id);
      state.map?.select(null);
      renderPins();
    },
    onShowBoards(pin) {
      if (state.url.view === 'list') setView('map');
      if (!state.url.filters.boards) setFilters({ ...state.url.filters, boards: true });
      state.map?.focus(pin.lat, pin.lng, 15);
      // About 1 km around the pin: say so when there is no board there yet.
      const near = state.boards.some(
        (b) => Math.abs(b.lat - pin.lat) < 0.01 && Math.abs(b.lng - pin.lng) < 0.01,
      );
      if (!near) toast('No To-Let boards spotted near here yet. Spotted one? Add it.');
    },
  });

  $dialog('dlg-pin').addEventListener('close', () => state.map?.select(null));
  $dialog('dlg-rent-pin').addEventListener('close', () => {
    // Closing the form without submitting drops the draft pin (unless we're moving it).
    if ($('placement-banner').hidden) {
      state.draft = null;
      state.map?.setDraft(null);
    }
  });

  // ---------- buttons ----------
  if (!BACKEND_READY) $('readonly-banner').hidden = false;
  syncAddUi();
  window.matchMedia('(hover: hover) and (pointer: fine)').addEventListener('change', syncAddUi);

  for (const id of ['btn-add', 'btn-add-top'])
    $(id).addEventListener('click', () => startPlacement());
  for (const id of ['btn-tolet', 'btn-tolet-top'])
    $(id).addEventListener('click', (e) => toletForm.start(e.currentTarget as HTMLElement));
  $('placement-cancel').addEventListener('click', () => {
    stopPlacement();
    if (state.placing === 'tolet') {
      toletForm.resume(null); // back to the photo, nothing lost
      return;
    }
    state.draft = null;
    state.map?.setDraft(null);
    (hasMouse() ? $('btn-add-top') : $('btn-add')).focus();
  });
  $('placement-use').addEventListener('click', () => {
    if (state.map) void pickSpot(state.map.getCenter());
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('placement-banner').hidden) $('placement-cancel').click();
  });

  $('share-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${SITE_URL}/`);
      toast('Link copied.');
    } catch {
      toast(`${SITE_URL}/`, 'info', 8000);
    }
  });

  // ---------- map tools: filters, list, stats, monsoon ----------
  void loadLocalities().then((ls) => {
    state.names = new Map(ls.map((l) => [l.slug, l.name]));
    state.localities = ls;
    renderPins();
  });
  list = setupListView({
    localityName: localityLabel,
    onOpen(pin, trigger) {
      void pinCard.open(pin, trigger);
    },
    onOpenBoard(board, trigger) {
      state.map?.selectBoard(board.id);
      boardCard.open(board, trigger);
    },
    placeName: (lat, lng) => nearestIn(state.localities, lat, lng)?.name ?? '',
  });
  filtersUi = setupFiltersDialog({
    get: () => state.url.filters,
    set: setFilters,
  });
  const stats = setupStats({
    demo: isDemo,
    bounds: () => state.map?.getBounds() ?? null,
    localityName: (slug) => localityLabel(slug) || slug,
  });
  $('btn-stats').addEventListener('click', (e) => stats.open(e.currentTarget as HTMLElement));
  $('btn-view-map').addEventListener('click', () => setView('map'));
  $('btn-view-list').addEventListener('click', () => setView('list'));
  $('btn-water').addEventListener('click', () => setWater(!state.url.water));
  $('map-empty-clear').addEventListener('click', () => setFilters({ ...DEFAULT_FILTERS }));
  setView(state.url.view);
  $('btn-water').setAttribute('aria-pressed', String(state.url.water));
  $('water-legend').hidden = !state.url.water;

  // ---------- welcome ----------
  // An introduction only: it asks for no agreement, closes with the button, ✕, Esc or a tap
  // outside, and is skipped when a shared link points at a pin (PHASE-2C §2c.1-C).
  const welcome = $dialog('dlg-welcome');
  welcome.addEventListener('close', markWelcomeSeen);
  if (!hasSeenWelcome() && !new URLSearchParams(location.search).has('pin')) openDialog(welcome);
  $('welcome-ok').addEventListener('click', () => closeDialog(welcome));

  // ---------- data + map in parallel ----------
  // Demo mode (?demo=normal|dense|stress) exists only in `npm run dev`: in production builds
  // import.meta.env.DEV is false, so this branch and the demo module are removed entirely.
  const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') : null;
  const pinsPromise = demo
    ? import('./demo/demo-data').then(({ SCENARIOS, demoPins }) => {
        const scenario = (demo in SCENARIOS ? demo : 'dense') as keyof typeof SCENARIOS;
        const banner = document.createElement('div');
        banner.id = 'demo-banner';
        banner.className = 'banner banner-demo';
        banner.setAttribute('role', 'note');
        banner.innerHTML = `<strong>DEMO MODE: fictional rentals, not real listings.</strong> Scenario "${scenario}", ${SCENARIOS[scenario]} pins. Adding pins is off. <a href="/">Exit demo</a>`;
        $('readonly-banner').before(banner);
        $('readonly-banner').hidden = true;
        canAdd = false;
        syncAddUi();
        return demoPins(scenario);
      })
    : fetchPins().catch(() => {
        toast('Could not load rents. Check your connection and refresh.', 'error', 8000);
        return [] as PublicPin[];
      });

  try {
    // Let the welcome dialog / first view paint before MapLibre's long start-up task blocks the
    // main thread (on slow phones it held back the first paint by seconds).
    await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    const { createMap } = await import('./map');
    state.map = await createMap($('map'));
    setStatus(null);
  } catch (err) {
    console.error(err);
    setStatus('The map could not load. Check your connection and refresh the page.');
    return;
  }

  state.pins = await pinsPromise;
  if (!demo) renderLiveCounts($('welcome-counts'), liveCounts(state.pins));
  // Optional DEMO examples next to the real rents, so a nearly empty map isn't blank. Off unless the
  // build sets VITE_DEMO_SHOWCASE=true, and only while real rents are fewer than the live-counts
  // threshold. They exist only in this page: never sent anywhere, never in the counts above, the
  // heatmap or the stats, and every card and row says DEMO.
  if (
    !demo &&
    import.meta.env.VITE_DEMO_SHOWCASE === 'true' &&
    state.pins.length < POLICY.liveCountsMin
  ) {
    const examples = await import('./demo/showcase')
      .then(({ showcasePins }) => showcasePins())
      .catch(() => [] as PublicPin[]);
    state.pins = [...state.pins, ...examples];
    state.showcase = examples.length;
    $('welcome-demo').hidden = $('stats-demo-note').hidden = !examples.length;
  }
  state.map.showWater(state.url.water);
  renderPins();
  // Boards are a separate layer; if they fail (e.g. before migration 0004) rents still show.
  if (!demo) {
    void fetchBoards()
      .then((boards) => {
        state.boards = boards;
        renderPins();
      })
      .catch((e: Error) => console.warn('To-Let boards not loaded:', e.message));
  }

  state.map.onBoardClick((id) => {
    const board = state.boards.find((b) => b.id === id);
    if (!board) return;
    state.map?.selectBoard(id);
    boardCard.open(board);
  });

  state.map.onPinClick((ids) => {
    const pins = ids
      .map((id) => state.pins.find((p) => p.id === id))
      .filter((p): p is PublicPin => Boolean(p));
    if (!pins.length) return;
    if (pins.length === 1) {
      state.map?.select(pins[0].id);
      void pinCard.open(pins[0]);
    } else {
      // Several rents at the same ~100 m spot (e.g. one building): let the user pick.
      void pinCard.openMany(pins, (p) => state.map?.select(p.id));
    }
  });

  // While choosing a spot, a click/tap picks it directly (same as "Use this spot").
  state.map.onMapClick((lat, lng) => void pickSpot({ lat, lng }));
  // Desktop only: clicking empty map starts a pin right there. On touch screens a tap is
  // usually exploring, so phones use the button + centre pin instead.
  state.map.onEmptyClick((lat, lng) => {
    if (!canAdd || !hasMouse() || document.querySelector('dialog[open]')) return;
    void pickSpot({ lat, lng });
  });

  // Deep links: /?pin=<id> and /?area=<slug>
  const params = new URLSearchParams(location.search);
  const pinId = params.get('pin');
  const area = params.get('area');
  if (pinId) {
    const pin = state.pins.find((p) => p.id === pinId);
    if (pin) {
      state.map.focus(pin.lat, pin.lng, 15);
      state.map.select(pin.id);
      void pinCard.open(pin);
    }
  } else if (area) {
    const loc = (await loadLocalities()).find((l) => l.slug === area);
    if (loc) state.map.focus(loc.lat, loc.lng, 14);
  }
}

void boot();
