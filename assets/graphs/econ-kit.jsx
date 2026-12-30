// econ-kit.jsx — shared toolkit for the Econ 101 animated graph series.
// Registers window.EconScene({ scene }) — a light, compact, embeddable player
// that renders one hand-authored scene from the SCENES registry below.
//
// Notation conventions (locked for the whole series):
//   • Equilibrium values:  P*/Q*  (with scenario subscript: P₀*, P₁*, Q₀*, Q₁*)
//   • Demand curves:       D₀, D₁
//   • Supply curves:       S₀, S₁
//
// Add a new example = write a Scene component + one entry in SCENES + a 1-line DC.

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  TIMELINE ENGINE (trimmed)                                                ║
// ╚══════════════════════════════════════════════════════════════════════════╝

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const Easing = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => t * (2 - t),
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => (--t) * t * t + 1,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1),
  easeOutBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};

function animate({ from = 0, to = 1, start = 0, end = 1, ease = Easing.easeInOutCubic }) {
  return (t) => {
    if (t <= start) return from;
    if (t >= end) return to;
    return from + (to - from) * ease((t - start) / (end - start));
  };
}

const TimelineContext = React.createContext({ time: 0, duration: 30 });
const useTime = () => React.useContext(TimelineContext).time;
const useTimeline = () => React.useContext(TimelineContext);

const SpriteContext = React.createContext({ localTime: 0, progress: 0, duration: 0 });
const useSprite = () => React.useContext(SpriteContext);

function Sprite({ start = 0, end = Infinity, children, keepMounted = false }) {
  const { time } = useTimeline();
  const visible = time >= start && time <= end;
  if (!visible && !keepMounted) return null;
  const duration = end - start;
  const localTime = Math.max(0, time - start);
  const value = { localTime, duration, visible,
    progress: duration > 0 && isFinite(duration) ? clamp(localTime / duration, 0, 1) : 0 };
  return React.createElement(SpriteContext.Provider, { value },
    typeof children === 'function' ? children(value) : children);
}

// ── Light, compact player ───────────────────────────────────────────────────
function MiniStage({ width = 1400, height = 1000, duration = 30,
                     persistKey = 'econ', background = '#ffffff', loop = true, calm = false, children }) {
  const still = calm && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [time, setTime] = React.useState(() => {
    if (still) return duration - 1;
    try { const v = parseFloat(localStorage.getItem(persistKey + ':t') || '0'); return isFinite(v) ? clamp(v, 0, duration) : 0; }
    catch { return 0; }
  });
  const [playing, setPlaying] = React.useState(!still);
  React.useEffect(() => {
    if (!calm || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => { setPlaying(!mq.matches); if (mq.matches) setTime(duration - 1); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [calm, duration]);
  const [hoverTime, setHoverTime] = React.useState(null);
  const [scale, setScale] = React.useState(1);
  const wrapRef = React.useRef(null);
  const raf = React.useRef(null);
  const last = React.useRef(null);

  React.useEffect(() => { try { localStorage.setItem(persistKey + ':t', String(time)); } catch {} }, [time, persistKey]);

  React.useEffect(() => {
    if (!wrapRef.current) return;
    const el = wrapRef.current;
    const barH = 46;
    const measure = () => setScale(Math.max(0.05, Math.min(el.clientWidth / width, (el.clientHeight - barH) / height)));
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [width, height]);

  React.useEffect(() => {
    if (!playing) { last.current = null; return; }
    const step = (ts) => {
      if (last.current == null) last.current = ts;
      const dt = (ts - last.current) / 1000; last.current = ts;
      setTime((t) => { let n = t + dt; if (n >= duration) { if (loop) n = n % duration; else { n = duration; setPlaying(false); } } return n; });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); last.current = null; };
  }, [playing, duration, loop]);

  React.useEffect(() => {
    const onKey = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') { e.preventDefault(); setPlaying(p => !p); }
      else if (e.code === 'ArrowLeft') setTime(t => clamp(t - (e.shiftKey ? 1 : 0.1), 0, duration));
      else if (e.code === 'ArrowRight') setTime(t => clamp(t + (e.shiftKey ? 1 : 0.1), 0, duration));
      else if (e.key === '0' || e.code === 'Home') setTime(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duration]);

  const displayTime = hoverTime != null ? hoverTime : time;
  const ctx = React.useMemo(() => ({ time: displayTime, duration }), [displayTime, duration]);

  return (
    <div ref={wrapRef} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
      alignItems: 'center', background: 'transparent', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', minHeight: 0 }}>
        <div style={{ width, height, background, position: 'relative', transform: `scale(${scale})`, transformOrigin: 'center', flexShrink: 0, overflow: 'hidden' }}>
          <TimelineContext.Provider value={ctx}>{children}</TimelineContext.Provider>
        </div>
      </div>
      <MiniBar time={displayTime} duration={duration} playing={playing}
        onPlayPause={() => setPlaying(p => !p)} onReset={() => setTime(0)}
        onSeek={setTime} onHover={setHoverTime} />
    </div>
  );
}

function MiniBar({ time, duration, playing, onPlayPause, onReset, onSeek, onHover }) {
  const trackRef = React.useRef(null);
  const [dragging, setDragging] = React.useState(false);
  const fromEv = React.useCallback((e) => {
    const r = trackRef.current.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * duration;
  }, [duration]);
  React.useEffect(() => {
    if (!dragging) return;
    const up = () => setDragging(false);
    const mv = (e) => { if (trackRef.current) onSeek(fromEv(e)); };
    window.addEventListener('mouseup', up); window.addEventListener('mousemove', mv);
    return () => { window.removeEventListener('mouseup', up); window.removeEventListener('mousemove', mv); };
  }, [dragging, fromEv, onSeek]);
  const pct = duration > 0 ? (time / duration) * 100 : 0;
  const ink = '#64748b';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '8px 14px', width: '100%',
      maxWidth: 540, alignSelf: 'center', color: ink, userSelect: 'none', flexShrink: 0 }}>
      <MiniIcon onClick={onReset} title="Replay (0)">
        <svg width="15" height="15" viewBox="0 0 14 14" fill="none"><path d="M3 2v10M12 2L5 7l7 5V2z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round"/></svg>
      </MiniIcon>
      <MiniIcon onClick={onPlayPause} title="Play/pause (space)">
        {playing
          ? <svg width="15" height="15" viewBox="0 0 14 14"><rect x="3" y="2" width="3" height="10" fill="currentColor"/><rect x="8" y="2" width="3" height="10" fill="currentColor"/></svg>
          : <svg width="15" height="15" viewBox="0 0 14 14"><path d="M3 2l9 5-9 5V2z" fill="currentColor"/></svg>}
      </MiniIcon>
      <div ref={trackRef}
        onMouseMove={(e) => { if (!trackRef.current) return; dragging ? onSeek(fromEv(e)) : onHover(fromEv(e)); }}
        onMouseLeave={() => { if (!dragging) onHover(null); }}
        onMouseDown={(e) => { setDragging(true); onSeek(fromEv(e)); onHover(null); }}
        style={{ flex: 1, height: 20, position: 'relative', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, height: 3, background: '#e2e8f0', borderRadius: 2 }} />
        <div style={{ position: 'absolute', left: 0, width: `${pct}%`, height: 3, background: '#2563eb', borderRadius: 2 }} />
        <div style={{ position: 'absolute', left: `${pct}%`, top: '50%', width: 11, height: 11, marginLeft: -5.5, marginTop: -5.5, background: '#2563eb', borderRadius: 6, boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
      </div>
    </div>
  );
}

function MiniIcon({ children, onClick, title }) {
  const [h, setH] = React.useState(false);
  return (
    <button onClick={onClick} title={title} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      style={{ width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: h ? '#f1f5f9' : 'transparent', border: 'none', borderRadius: 6, color: '#475569', cursor: 'pointer', padding: 0 }}>
      {children}
    </button>
  );
}

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  GRAPH KIT — geometry, palette, primitives                                ║
// ╚══════════════════════════════════════════════════════════════════════════╝

// Plot box inside the 1400×1000 canvas
const PL = 255, PR = 1145, PB = 700, PT = 170, PW = 890, PH = 530;
const FX = (f) => PL + f * PW;
const FY = (f) => PB - f * PH;
const prog = (t, a, b, ease = Easing.linear) => ease(clamp((t - a) / (b - a), 0, 1));

const COL = {
  ink: '#0f172a', slate: '#334155', body: '#475569', faint: '#94a3b8',
  axis: '#475569', blue: '#2563eb', red: '#dc2626', green: '#16a34a', amber: '#b45309',
  indigo: '#6d5ae6',
};
const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const GROT = "'Space Grotesk', system-ui, sans-serif";

// Shared timing skeleton (seconds) — every shift scene uses the same rhythm.
const T = {
  axis: [0.6, 2.4], sup: [4.7, 6.3], dem: [8.7, 10.3], eq: [12.7, 13.7],
  shift: [20.8, 23.4], ghost: [20.7, 21.7], newCurve: [21.3, 23.0],
  newEq: [22.6, 23.8], arrow: [24.7, 25.7], shiftStart: 20.8,
};

// A line segment that "draws in" from (x1,y1) toward (x2,y2) by fraction p.
function Seg({ x1, y1, x2, y2, stroke, w = 4, p = 1, dash, opacity = 1, cap = 'round' }) {
  return React.createElement('line', {
    x1, y1, x2: x1 + (x2 - x1) * p, y2: y1 + (y2 - y1) * p,
    stroke, strokeWidth: w, strokeLinecap: cap, strokeDasharray: dash, opacity });
}

// Absolutely-positioned HTML label in canvas coordinates (y = vertical center).
function Lab({ x, y, children, color = COL.ink, size = 30, weight = 700, align = 'left',
              italic = false, font = SANS, opacity = 1, halo = false }) {
  const tx = align === 'center' ? '-50%' : align === 'right' ? '-100%' : '0';
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(${tx}, -50%)`,
      color, fontFamily: font, fontSize: size, fontWeight: weight, fontStyle: italic ? 'italic' : 'normal',
      letterSpacing: '-0.01em', whiteSpace: 'nowrap', opacity, pointerEvents: 'none',
      textShadow: halo ? '0 0 7px #fff, 0 0 7px #fff, 0 1px 0 #fff' : 'none' }}>{children}</div>
  );
}

function Header({ text, opacity = 1 }) {
  return (
    <div style={{ position: 'absolute', left: '50%', top: 46, transform: 'translate(-50%,-50%)', opacity,
      fontFamily: GROT, fontSize: 18, fontWeight: 600, letterSpacing: '0.3em', textTransform: 'uppercase',
      color: COL.faint, whiteSpace: 'nowrap' }}>{text}</div>
  );
}

function Card() {
  return <div style={{ position: 'absolute', left: 120, top: 88, width: 1160, height: 702,
    background: '#ffffff', borderRadius: 24, border: '1px solid #ecedf1',
    boxShadow: '0 24px 60px -34px rgba(15,23,42,0.20), 0 2px 5px rgba(15,23,42,0.04)' }} />;
}

// SVG fragment: axes + arrowheads. Returns an array of elements.
function axesSvg(axisP, headP) {
  return [
    React.createElement(Seg, { key: 'y', x1: PL, y1: PB + 20, x2: PL, y2: 120, stroke: COL.axis, w: 3, p: axisP, cap: 'butt' }),
    React.createElement(Seg, { key: 'x', x1: PL - 40, y1: PB, x2: PR + 40, y2: PB, stroke: COL.axis, w: 3, p: axisP, cap: 'butt' }),
    React.createElement('polygon', { key: 'ya', points: `${PL - 8},132 ${PL},114 ${PL + 8},132`, fill: COL.axis, opacity: headP }),
    React.createElement('polygon', { key: 'xa', points: `${PR + 28},${PB - 8} ${PR + 46},${PB} ${PR + 28},${PB + 8}`, fill: COL.axis, opacity: headP }),
  ];
}
function AxisTitles({ opacity }) {
  return (
    <React.Fragment>
      <Lab x={PL + 22} y={132} color={COL.body} size={24} weight={700} opacity={opacity}>Price</Lab>
      <Lab x={PR + 40} y={PB + 30} color={COL.body} size={24} weight={700} align="right" opacity={opacity}>Quantity</Lab>
    </React.Fragment>
  );
}

function dot(x, y, opacity = 1, key = 'dot') {
  return React.createElement('g', { key, opacity }, [
    React.createElement('circle', { key: 'r', cx: x, cy: y, r: 12, fill: '#fff', stroke: COL.ink, strokeWidth: 3.5 }),
    React.createElement('circle', { key: 'c', cx: x, cy: y, r: 6, fill: COL.ink }),
  ]);
}

// Arrow helpers (svg fragment arrays). Head sits at the (x2 / y2) end.
function vArrow(x, y1, y2, color, op = 1) {
  const dir = y2 > y1 ? 1 : -1, base = y2 - dir * 15;
  return [
    React.createElement('line', { key: 'l', x1: x, y1, x2: x, y2: base, stroke: color, strokeWidth: 4.5, strokeLinecap: 'round', opacity: op }),
    React.createElement('polygon', { key: 'h', points: `${x - 8},${base} ${x},${y2} ${x + 8},${base}`, fill: color, opacity: op }),
  ];
}
function hArrow(y, x1, x2, color, op = 1) {
  const dir = x2 > x1 ? 1 : -1, base = x2 - dir * 15;
  return [
    React.createElement('line', { key: 'l', x1, y1: y, x2: base, y2: y, stroke: color, strokeWidth: 4.5, strokeLinecap: 'round', opacity: op }),
    React.createElement('polygon', { key: 'h', points: `${base},${y - 8} ${x2},${y} ${base},${y + 8}`, fill: color, opacity: op }),
  ];
}

// Double-headed horizontal span arrow between x1 and x2 at height y.
function doubleArrow(y, x1, x2, color, op = 1) {
  return [
    React.createElement('line', { key: 'l', x1: x1 + 13, y1: y, x2: x2 - 13, y2: y, stroke: color, strokeWidth: 4, strokeLinecap: 'round', opacity: op }),
    React.createElement('polygon', { key: 'a', points: `${x1 + 14},${y - 8} ${x1},${y} ${x1 + 14},${y + 8}`, fill: color, opacity: op }),
    React.createElement('polygon', { key: 'b', points: `${x2 - 14},${y - 8} ${x2},${y} ${x2 - 14},${y + 8}`, fill: color, opacity: op }),
  ];
}

// Diagonal arrow (shaft + head), tip at (x2,y2).
function gArrow(x1, y1, x2, y2, color, w = 11, op = 1, key = 'ga') {
  const ang = Math.atan2(y2 - y1, x2 - x1), hl = 24, hw = 16;
  const bx = x2 - Math.cos(ang) * hl, by = y2 - Math.sin(ang) * hl;
  const px = Math.cos(ang + Math.PI / 2), py = Math.sin(ang + Math.PI / 2);
  return React.createElement('g', { key, opacity: op }, [
    React.createElement('line', { key: 'l', x1, y1, x2: bx, y2: by, stroke: color, strokeWidth: w, strokeLinecap: 'round' }),
    React.createElement('polygon', { key: 'h', points: `${bx + px * hw},${by + py * hw} ${x2},${y2} ${bx - px * hw},${by - py * hw}`, fill: color }),
  ]);
}

// Superscript-qualified symbol, e.g. supSym('Q','s') → Qˢ rendered with <sup>.
function supSym(base, sup) {
  return React.createElement('span', null, base,
    React.createElement('sup', { style: { fontSize: '0.62em', fontWeight: 'inherit' } }, sup));
}

// Subscript-qualified symbol, e.g. subSym('D','H') → D_H rendered with <sub>.
function subSym(base, sub) {
  return React.createElement('span', null, base,
    React.createElement('sub', { style: { fontSize: '0.6em', fontWeight: 'inherit' } }, sub));
}

// Double-headed VERTICAL span arrow between y1 and y2 at column x.
function doubleArrowV(x, y1, y2, color, op = 1) {
  const top = Math.min(y1, y2), bot = Math.max(y1, y2);
  return [
    React.createElement('line', { key: 'l', x1: x, y1: top + 13, x2: x, y2: bot - 13, stroke: color, strokeWidth: 4, strokeLinecap: 'round', opacity: op }),
    React.createElement('polygon', { key: 'a', points: `${x - 8},${top + 14} ${x},${top} ${x + 8},${top + 14}`, fill: color, opacity: op }),
    React.createElement('polygon', { key: 'b', points: `${x - 8},${bot - 14} ${x},${bot} ${x + 8},${bot - 14}`, fill: color, opacity: op }),
  ];
}

// Dashed L-guides from a point to both axes.
function guides(x, y, color, opacity, key = 'g') {
  return React.createElement('g', { key, opacity }, [
    React.createElement('line', { key: 'h', x1: PL, y1: y, x2: x, y2: y, stroke: color, strokeWidth: 2.5, strokeDasharray: '6 8' }),
    React.createElement('line', { key: 'v', x1: x, y1: y, x2: x, y2: PB, stroke: color, strokeWidth: 2.5, strokeDasharray: '6 8' }),
  ]);
}

function Caption({ kicker, color, balance, children }) {
  const { localTime, duration } = useSprite();
  const inT = Easing.easeOutCubic(clamp(localTime / 0.5, 0, 1));
  const outStart = duration - 0.45;
  const outT = localTime > outStart ? Easing.easeInCubic(clamp((localTime - outStart) / 0.45, 0, 1)) : 0;
  const op = inT * (1 - outT), ty = (1 - inT) * 16 - outT * 12;
  return (
    <div style={{ position: 'absolute', left: '50%', top: 852, transform: `translate(-50%, ${ty}px)`,
      opacity: op, width: 1240, textAlign: 'center', pointerEvents: 'none' }}>
      <div style={{ display: 'inline-block', fontFamily: GROT, fontSize: 17, fontWeight: 700, letterSpacing: '0.2em',
        textTransform: 'uppercase', color, marginBottom: 14, padding: '5px 15px', borderRadius: 999, background: color + '14' }}>{kicker}</div>
      <div style={{ fontFamily: SANS, fontSize: 37, fontWeight: 500, lineHeight: 1.3, color: COL.slate, textWrap: balance ? 'balance' : undefined }}>{children}</div>
    </div>
  );
}

function CaptionStack({ steps }) {
  return steps.map((s, i) => (
    React.createElement(Sprite, { key: i, start: s.start, end: s.end },
      React.createElement(Caption, { kicker: s.kicker, color: s.color, balance: s.balance }, s.text))
  ));
}

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  SCENES                                                                    ║
// ╚══════════════════════════════════════════════════════════════════════════╝

// Curve endpoints shared by the shift scenes
const dA = { x: FX(0.04), y: FY(0.96) }, dB = { x: FX(0.96), y: FY(0.04) }; // demand
const sA = { x: FX(0.06), y: FY(0.06) }, sB = { x: FX(0.96), y: FY(0.96) }; // supply
const SHIFT_FRAC = 0.26, SHIFT_PX = SHIFT_FRAC * PW;

// ── DEMAND SHIFT ────────────────────────────────────────────────────────────
function SceneDemandShift() {
  const t = useTime();
  const axisP = prog(t, ...T.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const supP = prog(t, ...T.sup, Easing.easeInOutCubic);
  const demP = prog(t, ...T.dem, Easing.easeInOutCubic);
  const eqP = prog(t, ...T.eq, Easing.easeOutCubic);
  const shift = prog(t, ...T.shift, Easing.easeInOutCubic);
  const ghost = prog(t, ...T.ghost);
  const newC = prog(t, ...T.newCurve);
  const newE = prog(t, ...T.newEq);
  const arrowP = prog(t, ...T.arrow, Easing.easeOutCubic);

  const dx = SHIFT_PX * shift;
  const f = 0.5 + 0.13 * shift;          // equilibrium rides UP the supply curve
  const ex = FX(f), ey = FY(f);
  const E0y = FY(0.5), E0x = FX(0.5), E1y = FY(0.63), E1x = FX(0.63);
  const demLabel = t < T.shiftStart ? 'D' : 'D₀';

  return (
    <React.Fragment>
      <Card />
      <Header text="A Shift in Demand" opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <defs><clipPath id="clipD"><rect x={PL} y={PT - 60} width={PW} height={PB - (PT - 60)} /></clipPath></defs>
        {axesSvg(axisP, headP)}
        <Seg x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y} stroke={COL.blue} w={5} p={supP} opacity={clamp(supP * 8, 0, 1)} />
        <Seg x1={dA.x} y1={dA.y} x2={dB.x} y2={dB.y} stroke={COL.red} w={5} p={demP}
             opacity={(1 - 0.62 * ghost) * clamp(demP * 8, 0, 1)} dash={ghost > 0.55 ? '2 12' : undefined} />
        <g clipPath="url(#clipD)" transform={`translate(${dx},0)`} opacity={demP}>
          <line x1={dA.x} y1={dA.y} x2={dB.x} y2={dB.y} stroke={COL.red} strokeWidth={5} strokeLinecap="round" />
        </g>
        {guides(E0x, E0y, COL.faint, 0.55 * ghost, 'e0')}
        {guides(ex, ey, COL.slate, eqP, 'live')}
        <g opacity={eqP}>
          <line x1={PL - 8} y1={ey} x2={PL + 8} y2={ey} stroke={COL.slate} strokeWidth={3} />
          <line x1={ex} y1={PB - 8} x2={ex} y2={PB + 8} stroke={COL.slate} strokeWidth={3} />
        </g>
        {dot(ex, ey, eqP)}
        <g opacity={arrowP}>
          {vArrow(PL + 22, E0y, E1y + 6, COL.green, 1)}
          {hArrow(PB - 18, E0x, E1x - 6, COL.green, 1)}
        </g>
      </svg>

      <AxisTitles opacity={headP} />
      <Lab x={sB.x + 14} y={sB.y - 2} color={COL.blue} size={34} weight={700} italic font={GROT} opacity={supP} halo>S</Lab>
      <Lab x={dB.x + 12} y={dB.y + 4} color={COL.red} size={32} weight={700} italic font={GROT}
           opacity={demP * (1 - 0.45 * ghost)} halo>{demLabel}</Lab>
      <Lab x={1170} y={FY(0.30)} color={COL.red} size={32} weight={700} italic font={GROT} opacity={newC} halo>D₁</Lab>

      <Lab x={PL - 16} y={E0y} color={t < T.shiftStart ? COL.slate : COL.faint} size={26} weight={700} align="right" opacity={eqP} halo>P₀*</Lab>
      <Lab x={E0x} y={PB + 30} color={t < T.shiftStart ? COL.slate : COL.faint} size={26} weight={700} align="center" opacity={eqP} halo>Q₀*</Lab>
      <Lab x={PL - 16} y={E1y} color={COL.green} size={26} weight={800} align="right" opacity={newE} halo>P₁*</Lab>
      <Lab x={E1x} y={PB + 30} color={COL.green} size={26} weight={800} align="center" opacity={newE} halo>Q₁*</Lab>

      <CaptionStack steps={[
        { start: 0.6, end: 4.6, kicker: 'The market', color: COL.body, text: 'Price sits on the vertical axis, quantity on the horizontal.' },
        { start: 4.7, end: 8.6, kicker: 'Supply', color: COL.blue, text: 'The supply curve slopes upward — at higher prices, firms produce more.' },
        { start: 8.7, end: 12.6, kicker: 'Demand', color: COL.red, text: 'The demand curve slopes downward — at higher prices, buyers want less.' },
        { start: 12.7, end: 16.6, kicker: 'Equilibrium', color: COL.slate, text: 'Where the curves cross is equilibrium — price P₀* and quantity Q₀*.' },
        { start: 16.7, end: 20.7, kicker: 'A shock', color: COL.amber, text: 'Now buyers’ incomes rise, so they want more at every price.' },
        { start: 20.8, end: 24.6, kicker: 'The shift', color: COL.red, text: 'Demand shifts right — the entire curve moves outward from D₀ to D₁.' },
        { start: 24.7, end: 30, kicker: 'The result', color: COL.green, text: 'A new equilibrium: price rises to P₁* and quantity rises to Q₁*.' },
      ]} />
    </React.Fragment>
  );
}

// ── SUPPLY SHIFT ────────────────────────────────────────────────────────────
function SceneSupplyShift() {
  const t = useTime();
  const axisP = prog(t, ...T.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const supP = prog(t, ...T.sup, Easing.easeInOutCubic);
  const demP = prog(t, ...T.dem, Easing.easeInOutCubic);
  const eqP = prog(t, ...T.eq, Easing.easeOutCubic);
  const shift = prog(t, ...T.shift, Easing.easeInOutCubic);
  const ghost = prog(t, ...T.ghost);
  const newC = prog(t, ...T.newCurve);
  const newE = prog(t, ...T.newEq);
  const arrowP = prog(t, ...T.arrow, Easing.easeOutCubic);

  const dx = SHIFT_PX * shift;
  const f = 0.5 + 0.13 * shift;          // equilibrium rides DOWN the demand curve
  const ex = FX(f), ey = FY(1 - f);
  const E0y = FY(0.5), E0x = FX(0.5), E1y = FY(0.37), E1x = FX(0.63);
  const supLabel = t < T.shiftStart ? 'S' : 'S₀';

  return (
    <React.Fragment>
      <Card />
      <Header text="A Shift in Supply" opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <defs><clipPath id="clipS"><rect x={PL} y={PT - 60} width={PW} height={PB - (PT - 60)} /></clipPath></defs>
        {axesSvg(axisP, headP)}
        <Seg x1={dA.x} y1={dA.y} x2={dB.x} y2={dB.y} stroke={COL.red} w={5} p={demP} opacity={clamp(demP * 8, 0, 1)} />
        <Seg x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y} stroke={COL.blue} w={5} p={supP}
             opacity={(1 - 0.62 * ghost) * clamp(supP * 8, 0, 1)} dash={ghost > 0.55 ? '2 12' : undefined} />
        <g clipPath="url(#clipS)" transform={`translate(${dx},0)`} opacity={supP}>
          <line x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y} stroke={COL.blue} strokeWidth={5} strokeLinecap="round" />
        </g>
        {guides(E0x, E0y, COL.faint, 0.55 * ghost, 'e0')}
        {guides(ex, ey, COL.slate, eqP, 'live')}
        <g opacity={eqP}>
          <line x1={PL - 8} y1={ey} x2={PL + 8} y2={ey} stroke={COL.slate} strokeWidth={3} />
          <line x1={ex} y1={PB - 8} x2={ex} y2={PB + 8} stroke={COL.slate} strokeWidth={3} />
        </g>
        {dot(ex, ey, eqP)}
        <g opacity={arrowP}>
          {vArrow(PL + 22, E0y, E1y - 6, COL.red, 1)}
          {hArrow(PB - 18, E0x, E1x - 6, COL.green, 1)}
        </g>
      </svg>

      <AxisTitles opacity={headP} />
      <Lab x={dB.x + 12} y={dB.y + 4} color={COL.red} size={34} weight={700} italic font={GROT} opacity={demP} halo>D</Lab>
      <Lab x={sB.x + 14} y={sB.y - 2} color={COL.blue} size={32} weight={700} italic font={GROT}
           opacity={supP * (1 - 0.45 * ghost)} halo>{supLabel}</Lab>
      <Lab x={1170} y={FY(0.74)} color={COL.blue} size={32} weight={700} italic font={GROT} opacity={newC} halo>S₁</Lab>

      <Lab x={PL - 16} y={E0y} color={t < T.shiftStart ? COL.slate : COL.faint} size={26} weight={700} align="right" opacity={eqP} halo>P₀*</Lab>
      <Lab x={E0x} y={PB + 30} color={t < T.shiftStart ? COL.slate : COL.faint} size={26} weight={700} align="center" opacity={eqP} halo>Q₀*</Lab>
      <Lab x={PL - 16} y={E1y} color={COL.red} size={26} weight={800} align="right" opacity={newE} halo>P₁*</Lab>
      <Lab x={E1x} y={PB + 30} color={COL.green} size={26} weight={800} align="center" opacity={newE} halo>Q₁*</Lab>

      <CaptionStack steps={[
        { start: 0.6, end: 4.6, kicker: 'The market', color: COL.body, text: 'Price sits on the vertical axis, quantity on the horizontal.' },
        { start: 4.7, end: 8.6, kicker: 'Supply', color: COL.blue, text: 'The supply curve slopes upward — at higher prices, firms produce more.' },
        { start: 8.7, end: 12.6, kicker: 'Demand', color: COL.red, text: 'The demand curve slopes downward — at higher prices, buyers want less.' },
        { start: 12.7, end: 16.6, kicker: 'Equilibrium', color: COL.slate, text: 'Where the curves cross is equilibrium — price P₀* and quantity Q₀*.' },
        { start: 16.7, end: 20.7, kicker: 'A shock', color: COL.amber, text: 'Now a new technology lowers production costs at every output level.' },
        { start: 20.8, end: 24.6, kicker: 'The shift', color: COL.blue, text: 'Supply shifts right — the entire curve moves outward from S₀ to S₁.' },
        { start: 24.7, end: 30, kicker: 'The result', color: COL.green, text: 'A new equilibrium: price falls to P₁* while quantity rises to Q₁*.' },
      ]} />
    </React.Fragment>
  );
}

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  REGISTRY + DISPATCHER                                                      ║
// ╚══════════════════════════════════════════════════════════════════════════╝

// ── BOTH CURVES SHIFT (STEP BY STEP) ─────────────────────────────────────────
// Move the curves one at a time. Supply right first → Q up, P down. Then demand
// right → Q up again, P back up (counter-move). Quantity is unambiguous; the
// price depends on which shift is bigger — shown as a net-up and a net-down case.
const BB = {
  axis: [0.6, 2.4], sup: [3.0, 4.8], dem: [5.4, 7.2], eq: [8.0, 9.2],
  s1: [13.0, 15.6], qa1: [15.8, 16.8], pa1: [16.6, 17.8],
  s2: [20.0, 22.6], qa2: [22.8, 23.8], pa2: [23.6, 24.8],
  stepFade: [26.4, 28.2],
  caseA: [29.6, 32.6], netA: [32.6, 33.8], aFade: [35.0, 36.2],
  caseB: [35.6, 39.2], netB: [39.2, 40.4],
};

function SceneBothShift() {
  const t = useTime();
  const axisP = prog(t, ...BB.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const supP = prog(t, ...BB.sup, Easing.easeInOutCubic);
  const demP = prog(t, ...BB.dem, Easing.easeInOutCubic);
  const eqP = prog(t, ...BB.eq, Easing.easeOutCubic);
  const p1 = prog(t, ...BB.s1, Easing.easeInOutCubic);
  const p2 = prog(t, ...BB.s2, Easing.easeInOutCubic);
  const p3a = prog(t, ...BB.caseA, Easing.easeInOutCubic);
  const p3b = prog(t, ...BB.caseB, Easing.easeInOutCubic);
  const qa1 = prog(t, ...BB.qa1, Easing.easeOutCubic);
  const pa1 = prog(t, ...BB.pa1, Easing.easeOutCubic);
  const qa2 = prog(t, ...BB.qa2, Easing.easeOutCubic);
  const pa2 = prog(t, ...BB.pa2, Easing.easeOutCubic);
  const stepFade = prog(t, ...BB.stepFade, Easing.easeInOutCubic);
  const netA = prog(t, ...BB.netA, Easing.easeOutCubic);
  const aFade = prog(t, ...BB.aFade, Easing.easeInOutCubic);
  const netB = prog(t, ...BB.netB, Easing.easeOutCubic);

  // shift magnitudes (fraction of plot width). Base shifts are equal (0.18);
  // the cases add an extra 0.12 to demand (A) or supply (B).
  const S0 = 0.18, D0 = 0.18, EX = 0.12;
  const dxS = S0 * p1 + EX * p3b;
  const dxD = D0 * p2 + EX * p3a - EX * p3b;
  const xs = 0.5 + (dxD + dxS) / 2, ys = 0.5 + (dxD - dxS) / 2;
  const ex = FX(xs), ey = FY(ys);

  // fixed waypoints for the per-step arrows
  const Q0x = FX(0.5), P0y = FY(0.5);
  const E1x = FX(0.59), E1y = FY(0.41);   // after supply only
  const E2x = FX(0.68), E2y = FY(0.5);    // after demand too (equal shifts)

  const fadeS = clamp(Math.max(p1, p3b), 0, 1);
  const fadeD = clamp(Math.max(p2, p3a), 0, 1);
  const sMoved = t >= BB.s1[0] + 0.4;
  const dMoved = t >= BB.s2[0] + 0.4;
  const labFade = clamp(stepFade, 0, 1);

  const sLx = clamp(FX(0.80 + dxS) + 12, PL + 30, PR + 28);
  const dLx = clamp(FX(0.80 + dxD) + 12, PL + 30, PR + 28);

  return (
    <React.Fragment>
      <Card />
      <Header text="Both Curves Shift · Step by Step" opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <defs><clipPath id="clipBB"><rect x={PL} y={PT - 60} width={PW} height={PB - (PT - 60)} /></clipPath></defs>
        {axesSvg(axisP, headP)}

        {/* P₀ reference line */}
        <line x1={PL} y1={P0y} x2={PR + 20} y2={P0y} stroke={COL.faint} strokeWidth={2} strokeDasharray="2 10" opacity={0.5 * eqP} />

        {/* ghost originals */}
        <Seg x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y} stroke={COL.blue} w={5} p={supP}
             opacity={(1 - 0.62 * fadeS) * clamp(supP * 8, 0, 1)} dash={fadeS > 0.5 ? '2 12' : undefined} />
        <Seg x1={dA.x} y1={dA.y} x2={dB.x} y2={dB.y} stroke={COL.red} w={5} p={demP}
             opacity={(1 - 0.62 * fadeD) * clamp(demP * 8, 0, 1)} dash={fadeD > 0.5 ? '2 12' : undefined} />

        {/* moving copies */}
        <g clipPath="url(#clipBB)" transform={`translate(${dxS * PW},0)`} opacity={clamp(supP * 8, 0, 1)}>
          <line x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y} stroke={COL.blue} strokeWidth={5} strokeLinecap="round" />
        </g>
        <g clipPath="url(#clipBB)" transform={`translate(${dxD * PW},0)`} opacity={clamp(demP * 8, 0, 1)}>
          <line x1={dA.x} y1={dA.y} x2={dB.x} y2={dB.y} stroke={COL.red} strokeWidth={5} strokeLinecap="round" />
        </g>

        {/* live equilibrium */}
        {guides(ex, ey, COL.slate, eqP, 'live')}
        <g opacity={eqP}>
          <line x1={PL - 8} y1={ey} x2={PL + 8} y2={ey} stroke={COL.slate} strokeWidth={3} />
          <line x1={ex} y1={PB - 8} x2={ex} y2={PB + 8} stroke={COL.slate} strokeWidth={3} />
        </g>
        {dot(ex, ey, eqP)}

        {/* STEP 1 arrows (supply → blue): Q up, P down */}
        <g opacity={qa1 * (1 - stepFade)}>{hArrow(PB + 46, Q0x, E1x, COL.blue, 1)}</g>
        <g opacity={pa1 * (1 - stepFade)}>{vArrow(PL + 26, P0y, E1y, COL.blue, 1)}</g>

        {/* STEP 2 arrows (demand → red): Q up again, P back up */}
        <g opacity={qa2 * (1 - stepFade)}>{hArrow(PB + 46, E1x, E2x, COL.red, 1)}</g>
        <g opacity={pa2 * (1 - stepFade)}>{vArrow(PL + 54, E1y, E2y, COL.red, 1)}</g>

        {/* NET price arrows */}
        <g opacity={netA * (1 - aFade)}>{vArrow(PL + 26, P0y, FY(0.56), COL.green, 1)}</g>
        <g opacity={netB}>{vArrow(PL + 26, P0y, FY(0.44), COL.indigo, 1)}</g>
      </svg>

      <AxisTitles opacity={headP} />

      {/* supply labels */}
      <Lab x={sB.x + 14} y={sB.y - 2} color={COL.blue} size={30} weight={700} italic font={GROT} opacity={clamp(supP * 8, 0, 1) * (sMoved ? fadeS * 0.7 : 1)} halo>{sMoved ? 'S₀' : 'S'}</Lab>
      <Lab x={sLx} y={FY(0.80)} color={COL.blue} size={30} weight={700} italic font={GROT} opacity={sMoved ? clamp(supP * 8, 0, 1) : 0} halo>S₁</Lab>

      {/* demand labels */}
      <Lab x={dB.x + 12} y={dB.y + 4} color={COL.red} size={30} weight={700} italic font={GROT} opacity={clamp(demP * 8, 0, 1) * (dMoved ? fadeD * 0.7 : 1)} halo>{dMoved ? 'D₀' : 'D'}</Lab>
      <Lab x={dLx} y={FY(0.20)} color={COL.red} size={30} weight={700} italic font={GROT} opacity={dMoved ? clamp(demP * 8, 0, 1) : 0} halo>D₁</Lab>

      {/* P₀ / Q₀ references */}
      <Lab x={PL - 16} y={P0y} color={COL.faint} size={24} weight={700} align="right" opacity={eqP} halo>P₀</Lab>
      <Lab x={Q0x} y={PB + 30} color={COL.faint} size={24} weight={700} align="center" opacity={eqP * (1 - 0.5 * (p1))} halo>Q₀</Lab>

      {/* arrow annotations */}
      <Lab x={(Q0x + E1x) / 2} y={PB + 74} color={COL.blue} size={21} weight={800} align="center" opacity={qa1 * (1 - stepFade)} halo>Q ↑</Lab>
      <Lab x={(E1x + E2x) / 2} y={PB + 74} color={COL.red} size={21} weight={800} align="center" opacity={qa2 * (1 - stepFade)} halo>Q ↑</Lab>
      <Lab x={PL + 26} y={(P0y + E1y) / 2 + 6} color={COL.blue} size={21} weight={800} align="left" opacity={pa1 * (1 - stepFade)} halo>&nbsp;P ↓</Lab>
      <Lab x={PL + 80} y={(E1y + E2y) / 2} color={COL.red} size={21} weight={800} align="left" opacity={pa2 * (1 - stepFade)} halo>P ↑</Lab>

      {/* net labels */}
      <Lab x={PL + 44} y={FY(0.535)} color={COL.green} size={23} weight={800} align="left" opacity={netA * (1 - aFade)} halo>Net P ↑</Lab>
      <Lab x={PL + 44} y={FY(0.465)} color={COL.indigo} size={23} weight={800} align="left" opacity={netB} halo>Net P ↓</Lab>

      <CaptionStack steps={[
        { start: 0.6, end: 4.9, kicker: 'The market', color: COL.body, text: 'An economy in equilibrium: supply and demand meet at price P₀, quantity Q₀.' },
        { start: 5.0, end: 12.8, kicker: 'One at a time', color: COL.slate, text: 'Both curves will shift right — but let’s move them one at a time to see each effect.' },
        { start: 12.9, end: 19.5, kicker: '1 · Supply shifts right', color: COL.blue, text: 'Supply alone moves right: quantity rises, and the price falls.' },
        { start: 19.6, end: 25.9, kicker: '2 · Demand shifts right', color: COL.red, text: 'Now demand moves right too: quantity rises again — but price swings back up.' },
        { start: 26.0, end: 29.5, kicker: 'Quantity vs. price', color: COL.slate, text: 'Quantity rose on both steps. Price fell, then rose — so the net change is ambiguous.' },
        { start: 29.6, end: 35.1, kicker: 'Case A · price rises', color: COL.green, text: 'If the demand shift is the larger one, the upward push wins — price ends above P₀.' },
        { start: 35.2, end: 44, kicker: 'Case B · price falls', color: COL.indigo, text: 'If the supply shift is larger instead, the downward push wins — price ends below P₀.' },
      ]} />
    </React.Fragment>
  );
}

// ── PRICE CONTROLS (ceiling → floor, combined) ───────────────────────────────
// Open already at equilibrium, then introduce a price ceiling (shortage) and,
// once it clears, a price floor (surplus) — on the same curves.
const PC = {
  axis: [0.6, 2.0], sup: [2.2, 3.6], dem: [3.8, 5.2], eq: [5.4, 6.6],
  cLine: [10.6, 11.8], cDrops: [13.2, 14.4], cGap: [15.8, 17.0], cFade: [20.8, 22.0],
  fLine: [23.4, 24.6], fDrops: [26.0, 27.2], fGap: [28.6, 29.8],
};

function ScenerPriceControls() {
  const t = useTime();
  const axisP = prog(t, ...PC.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const supP = prog(t, ...PC.sup, Easing.easeInOutCubic);
  const demP = prog(t, ...PC.dem, Easing.easeInOutCubic);
  const eqP = prog(t, ...PC.eq, Easing.easeOutCubic);
  const cLineP = prog(t, ...PC.cLine, Easing.easeOutCubic);
  const cDropP = prog(t, ...PC.cDrops, Easing.easeOutCubic);
  const cGapP = prog(t, ...PC.cGap, Easing.easeOutCubic);
  const cFade = prog(t, ...PC.cFade, Easing.easeInOutCubic);
  const fLineP = prog(t, ...PC.fLine, Easing.easeOutCubic);
  const fDropP = prog(t, ...PC.fDrops, Easing.easeOutCubic);
  const fGapP = prog(t, ...PC.fGap, Easing.easeOutCubic);

  const cAlive = 1 - cFade;
  const Ex = FX(0.5), Ey = FY(0.5);
  const loX = FX(0.32), hiX = FX(0.68);             // the two policy quantities
  const cY = FY(0.32);                               // ceiling, below equilibrium
  const fY = FY(0.68);                               // floor, above equilibrium
  const headText = t < (PC.fLine[0] - 0.6) ? (t < (PC.cLine[0] - 0.6) ? 'Price Controls' : 'A Price Ceiling') : 'A Price Floor';
  const policyPresence = Math.max(cLineP * cAlive, fLineP);

  // generic apparatus (line + droplines + gap arrow) for one policy
  const policySvg = (lineY, alive, lineP, dropP, gapP, color, arrowY) => (
    <g opacity={alive}>
      <rect x={loX} y={lineY - 15} width={hiX - loX} height={30} fill={color} opacity={0.12 * gapP} rx={4} />
      <Seg x1={PL} y1={lineY} x2={PR + 30} y2={lineY} stroke={COL.ink} w={4} p={lineP} cap="butt" />
      <line x1={PL - 8} y1={lineY} x2={PL + 8} y2={lineY} stroke={COL.ink} strokeWidth={3} opacity={lineP} />
      <g opacity={dropP}>
        <line x1={loX} y1={lineY} x2={loX} y2={PB} stroke={COL.slate} strokeWidth={2.5} strokeDasharray="6 8" />
        <line x1={hiX} y1={lineY} x2={hiX} y2={PB} stroke={COL.slate} strokeWidth={2.5} strokeDasharray="6 8" />
        <line x1={loX} y1={PB - 8} x2={loX} y2={PB + 8} stroke={COL.slate} strokeWidth={3} />
        <line x1={hiX} y1={PB - 8} x2={hiX} y2={PB + 8} stroke={COL.slate} strokeWidth={3} />
        <circle cx={loX} cy={lineY} r={6.5} fill="#fff" stroke={COL.ink} strokeWidth={3} />
        <circle cx={hiX} cy={lineY} r={6.5} fill="#fff" stroke={COL.ink} strokeWidth={3} />
      </g>
      <g opacity={gapP}>{doubleArrow(arrowY, loX, hiX, color, 1)}</g>
    </g>
  );

  return (
    <React.Fragment>
      <Card />
      <Header text={headText} opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {axesSvg(axisP, headP)}

        <Seg x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y} stroke={COL.blue} w={5} p={supP} opacity={clamp(supP * 8, 0, 1)} />
        <Seg x1={dA.x} y1={dA.y} x2={dB.x} y2={dB.y} stroke={COL.red} w={5} p={demP} opacity={clamp(demP * 8, 0, 1)} />

        {/* equilibrium reference — persists, dims while a policy is active */}
        {guides(Ex, Ey, COL.faint, eqP * (1 - 0.45 * policyPresence), 'eq')}
        {dot(Ex, Ey, eqP * (1 - 0.35 * policyPresence))}

        {/* ceiling, then floor */}
        {policySvg(cY, cAlive, cLineP, cDropP, cGapP, COL.amber, cY - 30)}
        {policySvg(fY, 1, fLineP, fDropP, fGapP, COL.indigo, PB + 70)}
      </svg>

      <AxisTitles opacity={headP} />
      <Lab x={sB.x + 14} y={sB.y - 2} color={COL.blue} size={34} weight={700} italic font={GROT} opacity={clamp(supP * 8, 0, 1)} halo>S</Lab>
      <Lab x={dB.x + 12} y={dB.y + 4} color={COL.red} size={34} weight={700} italic font={GROT} opacity={clamp(demP * 8, 0, 1)} halo>D</Lab>

      {/* equilibrium labels */}
      <Lab x={PL - 16} y={Ey} color={COL.faint} size={24} weight={700} align="right" opacity={eqP * (1 - 0.5 * policyPresence)} halo>P*</Lab>
      <Lab x={Ex} y={PB + 30} color={COL.faint} size={24} weight={700} align="center" opacity={eqP * (1 - 0.5 * policyPresence)} halo>Q*</Lab>

      {/* CEILING labels */}
      <Lab x={PL - 16} y={cY} color={COL.ink} size={25} weight={800} align="right" opacity={cLineP * cAlive} halo>{supSym('P', 'c')}</Lab>
      <Lab x={PR + 22} y={cY} color={COL.ink} size={22} weight={700} align="left" opacity={cLineP * cAlive} halo>Price ceiling</Lab>
      <Lab x={loX} y={PB + 30} color={COL.slate} size={25} weight={700} align="center" opacity={cDropP * cAlive} halo>{supSym('Q', 's')}</Lab>
      <Lab x={hiX} y={PB + 30} color={COL.slate} size={25} weight={700} align="center" opacity={cDropP * cAlive} halo>{supSym('Q', 'd')}</Lab>
      <Lab x={(loX + hiX) / 2} y={cY - 58} color={COL.amber} size={29} weight={800} align="center" opacity={cGapP * cAlive} halo>Shortage</Lab>

      {/* FLOOR labels */}
      <Lab x={PL - 16} y={fY} color={COL.ink} size={25} weight={800} align="right" opacity={fLineP} halo>{supSym('P', 'f')}</Lab>
      <Lab x={PR + 22} y={fY} color={COL.ink} size={22} weight={700} align="left" opacity={fLineP} halo>Price floor</Lab>
      <Lab x={loX} y={PB + 30} color={COL.slate} size={25} weight={700} align="center" opacity={fDropP} halo>{supSym('Q', 'd')}</Lab>
      <Lab x={hiX} y={PB + 30} color={COL.slate} size={25} weight={700} align="center" opacity={fDropP} halo>{supSym('Q', 's')}</Lab>
      <Lab x={(loX + hiX) / 2} y={PB + 100} color={COL.indigo} size={29} weight={800} align="center" opacity={fGapP} halo>Surplus</Lab>

      <CaptionStack steps={[
        { start: 0.6, end: 5.3, kicker: 'The market', color: COL.body, text: 'Supply slopes up, demand slopes down — price on the vertical axis, quantity on the horizontal.' },
        { start: 5.4, end: 10.5, kicker: 'Equilibrium', color: COL.slate, text: 'Left alone, the market clears at price P* and quantity Q*.' },
        { start: 10.6, end: 15.7, kicker: 'A price ceiling', color: COL.ink, text: 'A price ceiling is a legal maximum, set below equilibrium.' },
        { start: 15.8, end: 22.0, kicker: 'A shortage', color: COL.amber, text: 'At that low price buyers demand Qᵈ but firms supply only Qˢ — the gap is a shortage.' },
        { start: 22.1, end: 28.5, kicker: 'A price floor', color: COL.ink, text: 'Now the opposite: a price floor is a legal minimum, set above equilibrium.' },
        { start: 28.6, end: 38, kicker: 'A surplus', color: COL.indigo, text: 'At that high price firms supply Qˢ but buyers want only Qᵈ — the gap is a surplus.' },
      ]} />
    </React.Fragment>
  );
}

// ── DEMAND SHOCKS: FLEXIBLE vs FIXED PRICES ──────────────────────────────────
// The SAME three demand shocks (weak Dᴸ, normal Dᴹ, strong Dᴴ) hit two regimes:
//   Case A — output fixed (vertical supply): the PRICE moves to clear.
//   Case B — price fixed (horizontal supply): the QUANTITY sold moves.
const DR = {
  axis: [0.6, 2.2], supA: [3.4, 4.6],
  demM: [5.0, 6.1], demL: [6.2, 7.3], demH: [7.4, 8.5],
  dotsA: [8.8, 10.0], guidesA: [9.4, 11.0], priceArrow: [11.4, 12.6],
  fade: [15.0, 15.9], supB: [15.9, 17.2],
  dotsB: [17.6, 18.9], dropsB: [18.3, 19.9], qtyArrow: [20.4, 21.6],
};

// Visible endpoints of a demand line y = 1 - x + dx, clamped to the unit plot box.
function demandEnds(dx) {
  const xa = Math.max(0, dx), ya = 1 - xa + dx;
  const xb = Math.min(1, 1 + dx), yb = 1 - xb + dx;
  return { ax: FX(xa), ay: FY(ya), bx: FX(xb), by: FY(yb) };
}

function SceneDemandRegimes() {
  const t = useTime();
  const axisP = prog(t, ...DR.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const supAdraw = prog(t, ...DR.supA, Easing.easeInOutCubic);
  const supAop = clamp(supAdraw * 8, 0, 1);
  const aAlive = clamp(1 - prog(t, ...DR.fade, Easing.easeInOutCubic), 0, 1);
  const dP = { H: prog(t, ...DR.demH, Easing.easeInOutCubic), M: prog(t, ...DR.demM, Easing.easeInOutCubic), L: prog(t, ...DR.demL, Easing.easeInOutCubic) };
  const dotsAp = prog(t, ...DR.dotsA, Easing.easeOutCubic) * aAlive;
  const guidesAp = prog(t, ...DR.guidesA, Easing.easeOutCubic) * aAlive;
  const priceArrP = prog(t, ...DR.priceArrow, Easing.easeOutCubic) * aAlive;
  const supBdraw = prog(t, ...DR.supB, Easing.easeInOutCubic);
  const supBop = clamp(supBdraw * 8, 0, 1);
  const dotsBp = prog(t, ...DR.dotsB, Easing.easeOutCubic);
  const dropsBp = prog(t, ...DR.dropsB, Easing.easeOutCubic);
  const qtyArrP = prog(t, ...DR.qtyArrow, Easing.easeOutCubic);

  const D = 0.22;
  const curves = [ { sub: 'H', dx: D }, { sub: 'M', dx: 0 }, { sub: 'L', dx: -D } ];
  const Ax = FX(0.5);              // vertical supply: fixed quantity Q̄
  const aY = (dx) => FY(0.5 + dx); // case-A equilibrium height (on the vertical line)
  const By = FY(0.5);              // horizontal supply: fixed price P̄
  const bX = (dx) => FX(0.5 + dx); // case-B equilibrium quantity (on the horizontal line)
  const vTop = FY(0.93);
  const dLab = { H: { x: PR + 16, y: FY(0.22) }, M: { x: FX(0.995), y: FY(0.05) }, L: { x: FX(0.78) + 16, y: PB - 26 } };

  return (
    <React.Fragment>
      <Card />
      <Header text="Demand Shocks · Flexible vs. Fixed Prices" opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {axesSvg(axisP, headP)}

        {/* supply lines: vertical (fixed Q) then horizontal (fixed P) */}
        <Seg x1={Ax} y1={PB} x2={Ax} y2={vTop} stroke={COL.blue} w={5} p={supAdraw} opacity={supAop * aAlive} />
        <Seg x1={PL} y1={By} x2={PR + 26} y2={By} stroke={COL.blue} w={5} p={supBdraw} opacity={supBop} cap="butt" />

        {/* three demand curves */}
        {curves.map((c) => {
          const e = demandEnds(c.dx);
          return <Seg key={'d' + c.sub} x1={e.ax} y1={e.ay} x2={e.bx} y2={e.by} stroke={COL.red} w={5} p={dP[c.sub]} opacity={clamp(dP[c.sub] * 8, 0, 1)} />;
        })}

        {/* Case A — horizontal price guides + dots */}
        {curves.map((c) => <line key={'ga' + c.sub} x1={PL} y1={aY(c.dx)} x2={Ax} y2={aY(c.dx)} stroke={COL.slate} strokeWidth={2.5} strokeDasharray="6 8" opacity={guidesAp} />)}
        <g opacity={guidesAp}>
          {curves.map((c) => <line key={'ta' + c.sub} x1={PL - 8} y1={aY(c.dx)} x2={PL + 8} y2={aY(c.dx)} stroke={COL.slate} strokeWidth={3} />)}
        </g>
        {curves.map((c) => dot(Ax, aY(c.dx), dotsAp, 'da' + c.sub))}
        <g opacity={priceArrP}>{doubleArrowV(PL + 38, aY(D), aY(-D), COL.green, 1)}</g>

        {/* Case B — vertical quantity droplines + dots */}
        {curves.map((c) => <line key={'gb' + c.sub} x1={bX(c.dx)} y1={By} x2={bX(c.dx)} y2={PB} stroke={COL.slate} strokeWidth={2.5} strokeDasharray="6 8" opacity={dropsBp} />)}
        <g opacity={dropsBp}>
          {curves.map((c) => <line key={'tb' + c.sub} x1={bX(c.dx)} y1={PB - 8} x2={bX(c.dx)} y2={PB + 8} stroke={COL.slate} strokeWidth={3} />)}
        </g>
        {curves.map((c) => dot(bX(c.dx), By, dotsBp, 'db' + c.sub))}
        <g opacity={qtyArrP}>{doubleArrow(FY(0.16), bX(-D), bX(D), COL.green, 1)}</g>

        {/* fixed-Q / fixed-P ticks (blue, to match the supply lines) */}
        <line x1={Ax} y1={PB - 8} x2={Ax} y2={PB + 8} stroke={COL.blue} strokeWidth={3} opacity={supAop * aAlive} />
        <line x1={PL - 8} y1={By} x2={PL + 8} y2={By} stroke={COL.blue} strokeWidth={3} opacity={supBop} />
      </svg>

      <AxisTitles opacity={headP} />

      {/* supply labels */}
      <Lab x={Ax + 14} y={vTop + 4} color={COL.blue} size={32} weight={700} italic font={GROT} opacity={supAop * aAlive} halo>S</Lab>
      <Lab x={PR + 20} y={By} color={COL.blue} size={32} weight={700} italic font={GROT} opacity={supBop} halo>S</Lab>

      {/* demand labels */}
      {curves.map((c) => (
        <Lab key={'dl' + c.sub} x={dLab[c.sub].x} y={dLab[c.sub].y} color={COL.red} size={30} weight={700} italic font={GROT} opacity={clamp(dP[c.sub] * 8, 0, 1)} halo>{subSym('D', c.sub)}</Lab>
      ))}

      {/* Case A price labels + fixed quantity */}
      {curves.map((c) => (
        <Lab key={'pl' + c.sub} x={PL - 16} y={aY(c.dx)} color={COL.slate} size={25} weight={700} align="right" opacity={guidesAp} halo>{subSym('P', c.sub)}</Lab>
      ))}
      <Lab x={Ax} y={PB + 30} color={COL.blue} size={26} weight={800} align="center" opacity={supAop * aAlive} halo>Q&#772;</Lab>

      {/* Case B quantity labels + fixed price */}
      {curves.map((c) => (
        <Lab key={'ql' + c.sub} x={bX(c.dx)} y={PB + 30} color={COL.slate} size={25} weight={700} align="center" opacity={dropsBp} halo>{subSym('Q', c.sub)}</Lab>
      ))}
      <Lab x={PL - 16} y={By} color={COL.blue} size={26} weight={800} align="right" opacity={supBop} halo>P&#772;</Lab>

      <CaptionStack steps={[
        { start: 0.6, end: 3.3, kicker: 'The market', color: COL.body, text: 'Price on the vertical axis, quantity on the horizontal.' },
        { start: 3.4, end: 4.9, kicker: 'Fixed output', color: COL.blue, text: 'First, output is fixed at capacity Q̄ — so supply is vertical.' },
        { start: 5.0, end: 8.7, kicker: 'Demand shocks', color: COL.red, text: 'A demand shock can be weak, normal, or strong — Dᴸ, Dᴹ, Dᴴ.' },
        { start: 8.8, end: 14.7, kicker: 'Flexible prices', color: COL.slate, text: 'Quantity can’t move, so the price clears the market — weak demand pulls it down, strong demand pushes it up.' },
        { start: 14.8, end: 17.5, kicker: 'Now fix the price', color: COL.amber, text: 'Instead, hold the price fixed at P̄ — now supply is horizontal.' },
        { start: 17.6, end: 22.5, kicker: 'Fixed prices', color: COL.slate, text: 'Price can’t move, so the quantity sold adjusts — weak demand sells less, strong demand sells more.' },
        { start: 22.6, end: 31, kicker: 'The takeaway', color: COL.green, text: 'Flexible prices absorb the shock through price; fixed prices absorb it through quantity.' },
      ]} />
    </React.Fragment>
  );
}

// ── THE BUDGET LINE: POPCORN vs COKE ─────────────────────────────────────────
// $24 of movie-snack money. Popcorn ($4) on the y-axis, Coke ($2) on the x-axis.
// Intercepts = income / price. The line is every mix that costs exactly $24;
// the shaded triangle is what's affordable. Then Coke jumps to $3 and the line
// pivots about the unchanged popcorn intercept — steeper slope, smaller set.
const BG = {
  axis: [0.6, 2.2], yPt: [3.2, 4.6], xPt: [5.6, 7.0],
  line: [8.4, 10.6], shade: [11.4, 12.9], region: [13.0, 14.4],
  piv: [19.0, 22.4], oldGhost: [18.8, 19.8], newCall: [19.8, 21.4], moveArrow: [22.8, 24.2],
};

// X = Coke (0–16 cups), Y = Popcorn (0–8 tubs).
const GX = (coke) => FX(coke / 16);
const GY = (pop) => FY(pop / 8);

// A "income / price = n" fraction callout rendered in HTML.
function FracCallout({ x, y, den, result, color, opacity }) {
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: 'translate(-50%,-50%)', opacity,
      fontFamily: SANS, color, pointerEvents: 'none', whiteSpace: 'nowrap',
      textShadow: '0 0 7px #fff, 0 0 7px #fff, 0 0 7px #fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ fontSize: 22, fontWeight: 700, padding: '0 8px 3px' }}>Income = $24</div>
          <div style={{ height: 3, alignSelf: 'stretch', background: color, borderRadius: 2 }}></div>
          <div style={{ fontSize: 22, fontWeight: 700, padding: '3px 8px 0' }}>{den}</div>
        </div>
        <div style={{ fontSize: 30, fontWeight: 800 }}>= {result}</div>
      </div>
    </div>
  );
}

function SceneBudgetLine() {
  const t = useTime();
  const axisP = prog(t, ...BG.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const yPtP = prog(t, ...BG.yPt, Easing.easeOutCubic);
  const xPtP = prog(t, ...BG.xPt, Easing.easeOutCubic);
  const lineP = prog(t, ...BG.line, Easing.easeInOutCubic);
  const shadeP = prog(t, ...BG.shade, Easing.easeOutCubic);
  const regionP = prog(t, ...BG.region, Easing.easeOutCubic);
  const piv = prog(t, ...BG.piv, Easing.easeInOutCubic);
  const ghostP = prog(t, ...BG.oldGhost, Easing.easeOutCubic);
  const newCallP = prog(t, ...BG.newCall, Easing.easeOutCubic);
  const moveP = prog(t, ...BG.moveArrow, Easing.easeOutCubic);

  // Popcorn intercept (6 tubs) is fixed; coke intercept slides 12 → 8 cups.
  const yiX = GX(0), yiY = GY(6);
  const cokeMax = 12 - 4 * piv;           // 12 → 8
  const xiX = GX(cokeMax), xiY = GY(0);
  const oxiX = GX(12);                      // original coke intercept (ghost)

  const tri = `${GX(0)},${GY(0)} ${yiX},${yiY} ${xiX},${xiY}`;
  const cokeOldOp = xPtP * (1 - ghostP);

  return (
    <React.Fragment>
      <Card />
      <Header text="The Budget Line · Snacks at the Movies" opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {axesSvg(axisP, headP)}

        {/* attainable region */}
        <polygon points={tri} fill="#8ebda3" opacity={0.14 * shadeP} />

        {/* old (ghost) budget line after the pivot */}
        <line x1={yiX} y1={yiY} x2={oxiX} y2={xiY} stroke={COL.blue} strokeWidth={4}
              strokeDasharray="3 11" strokeLinecap="round" opacity={0.5 * ghostP} />

        {/* leaders from the callouts to the intercepts — stop just under each equation */}
        <line x1={yiX} y1={yiY} x2={GX(2.0)} y2={GY(7.0) + 34} stroke={COL.body} strokeWidth={2} opacity={yPtP * (1 - 0.4 * piv)} />
        <line x1={oxiX} y1={xiY} x2={GX(9.8)} y2={GY(2.7) + 34} stroke={COL.body} strokeWidth={2} opacity={cokeOldOp} />
        <line x1={xiX} y1={xiY} x2={GX(6.9)} y2={GY(2.7) + 34} stroke={COL.body} strokeWidth={2} opacity={newCallP} />

        {/* the budget line */}
        <Seg x1={yiX} y1={yiY} x2={xiX} y2={xiY} stroke={COL.blue} w={6} p={lineP} opacity={clamp(lineP * 8, 0, 1)} />

        {/* intercept dots */}
        {dot(yiX, yiY, yPtP)}
        {dot(oxiX, xiY, xPtP * (1 - ghostP))}
        {dot(xiX, xiY, Math.max(xPtP * (1 - piv), newCallP))}

        {/* intercept ticks + numbers on the axes */}
        <line x1={PL - 8} y1={yiY} x2={PL + 8} y2={yiY} stroke={COL.axis} strokeWidth={3} opacity={yPtP} />
        <line x1={oxiX} y1={PB - 8} x2={oxiX} y2={PB + 8} stroke={COL.axis} strokeWidth={3} opacity={xPtP * (1 - ghostP)} />
        <line x1={xiX} y1={PB - 8} x2={xiX} y2={PB + 8} stroke={COL.axis} strokeWidth={3} opacity={newCallP} />

        {/* coke intercept moves inward */}
        <g opacity={moveP}>{hArrow(PB + 54, oxiX, xiX + 4, COL.amber, 1)}</g>
      </svg>

      {/* axis titles */}
      <Lab x={PL + 20} y={132} color={COL.body} size={24} weight={700} opacity={headP}>Popcorn (tubs)</Lab>
      <Lab x={PR + 40} y={PB + 34} color={COL.body} size={24} weight={700} align="right" opacity={headP}>Coke (cups)</Lab>

      {/* intercept numbers */}
      <Lab x={PL - 18} y={yiY} color={COL.ink} size={26} weight={800} align="right" opacity={yPtP} halo>6</Lab>
      <Lab x={oxiX} y={PB + 32} color={COL.ink} size={26} weight={800} align="center" opacity={xPtP * (1 - ghostP)} halo>12</Lab>
      <Lab x={xiX} y={PB + 32} color={COL.amber} size={26} weight={800} align="center" opacity={newCallP} halo>8</Lab>

      {/* region labels */}
      <Lab x={GX(2.4)} y={GY(1.5)} color="#8ebda3" size={32} weight={800} align="center" opacity={regionP} halo>Attainable</Lab>
      <Lab x={GX(9.4)} y={GY(5.6)} color={COL.body} size={32} weight={800} align="center" opacity={regionP} halo>Unattainable</Lab>

      {/* fraction callouts */}
      <FracCallout x={GX(2.4)} y={GY(7.0)} den={<span>P<sub style={{ fontSize: '0.62em' }}>popcorn</sub> = $4</span>} result="6" color={COL.blue} opacity={yPtP * (1 - 0.45 * piv)} />
      <FracCallout x={GX(10.2)} y={GY(2.7)} den={<span>P<sub style={{ fontSize: '0.62em' }}>coke</sub> = $2</span>} result="12" color={COL.blue} opacity={cokeOldOp} />
      <FracCallout x={GX(7.2)} y={GY(2.7)} den={<span>P<sub style={{ fontSize: '0.62em' }}>coke</sub> = $3</span>} result="8" color={COL.amber} opacity={newCallP} />

      <CaptionStack steps={[
        { start: 0.6, end: 3.1, kicker: 'Movie night', color: COL.body, text: 'You and your friends have $24 to spend on snacks — popcorn or coke.' },
        { start: 3.2, end: 5.5, kicker: 'All popcorn', color: COL.blue, text: 'At $4 a tub, the whole $24 buys 6 tubs of popcorn and zero cokes.' },
        { start: 5.6, end: 8.3, kicker: 'All coke', color: COL.blue, text: 'At $2 a cup, that same $24 buys 12 cokes and no popcorn.' },
        { start: 8.4, end: 11.3, kicker: 'The budget line', color: COL.slate, text: 'Connect them: every mix of popcorn and coke that costs exactly $24.' },
        { start: 11.4, end: 15.5, kicker: 'What you can afford', color: '#8ebda3', text: 'On or below the line is attainable; above it costs more than $24 — out of reach.' },
        { start: 15.6, end: 18.9, kicker: 'Prices change', color: COL.amber, text: 'Now the theater raises coke to $3 a cup. Popcorn still costs $4.' },
        { start: 19.0, end: 22.7, kicker: 'The line pivots', color: COL.slate, text: 'Popcorn’s max is unchanged, but $24 now buys only 8 cokes — the line swings inward.' },
        { start: 22.8, end: 30, kicker: 'The takeaway', color: COL.green, text: 'A higher price steepens the slope and shrinks the set of snacks you can afford.' },
      ].map((c) => ({ ...c, balance: true }))} />
    </React.Fragment>
  );
}

// ── PRODUCTION POSSIBILITIES FRONTIER: CONSUMPTION vs INVESTMENT ─────────────
// Concave frontier (quarter-ellipse, bowed out). Attainable region under it.
// Then the frontier shifts outward (growth), and the SIZE of that shift depends
// on today's choice: consume now (point P) → small shift; invest (point F) → big.
const lerp = (a, b, u) => a + (b - a) * u;
function ppfPt(rx, ry, th) { return { x: PL + rx * Math.cos(th), y: PB - ry * Math.sin(th) }; }
function ppfPath(rx, ry, n = 56) {
  let d = '';
  for (let i = 0; i <= n; i++) { const th = (Math.PI / 2) * (1 - i / n); const p = ppfPt(rx, ry, th); d += (i ? 'L' : 'M') + p.x.toFixed(2) + ' ' + p.y.toFixed(2); }
  return d;
}
function ppfRegion(rx, ry, n = 56) {
  let d = `M ${PL} ${PB} L ${PL} ${(PB - ry).toFixed(2)} `;
  for (let i = 0; i <= n; i++) { const th = (Math.PI / 2) * (1 - i / n); const p = ppfPt(rx, ry, th); d += 'L' + p.x.toFixed(2) + ' ' + p.y.toFixed(2); }
  return d + ' Z';
}

const PPF = {
  axis: [0.6, 2.4], curve: [3.0, 5.4], region: [5.6, 7.0], wPt: [6.0, 7.0],
  toGray: [10.0, 11.6], grow: [10.2, 12.8], arrows: [12.6, 13.8], wFade: [10.4, 11.8],
  labels: [15.0, 16.0], ptP: [15.2, 16.2], morph: [20.4, 24.6],
};
const NAVY = '#1d3a8a';

function SceneProductionFrontier(props) {
  const tw = (props && props.tweaks) || {};
  const fillCur = tw.fillCurrent || '#8ebda3';
  const fillFut = tw.fillFuture || '#8ebda3';
  const t = useTime();
  const axisP = prog(t, ...PPF.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const curveP = prog(t, ...PPF.curve, Easing.easeInOutCubic);
  const regionP = prog(t, ...PPF.region, Easing.easeOutCubic);
  const wP = prog(t, ...PPF.wPt, Easing.easeOutCubic);
  const grayP = prog(t, ...PPF.toGray, Easing.easeInOutCubic);
  const growP = prog(t, ...PPF.grow, Easing.easeInOutCubic);
  const arrowsP = prog(t, ...PPF.arrows, Easing.easeOutCubic);
  const wFade = prog(t, ...PPF.wFade, Easing.easeInOutCubic);
  const labelsP = prog(t, ...PPF.labels, Easing.easeOutCubic);
  const ptPp = prog(t, ...PPF.ptP, Easing.easeOutBack);
  const morph = prog(t, ...PPF.morph, Easing.easeInOutCubic);

  // frontier radii
  const rx0 = 0.42 * PW, ry0 = 0.66 * PH;            // current frontier
  const fx = lerp(0.56 * PW, 0.74 * PW, morph);       // future frontier (grows)
  const fy = lerp(0.80 * PH, 0.97 * PH, morph);

  // chosen point slides along the CURRENT frontier: P (consume) → F (invest)
  const thP = 0.40, thF = 1.18;                       // radians (low→high investment)
  const cth = lerp(thP, thF, morph);
  const cPt = ppfPt(rx0, ry0, cth);
  const ptLabel = morph < 0.5 ? 'P' : 'F';

  // growth arrows in the band between current and future frontiers
  const bandArrow = (th, key) => {
    const a = ppfPt(lerp(rx0, fx, 0.14), lerp(ry0, fy, 0.14), th);
    const b = ppfPt(lerp(rx0, fx, 0.74), lerp(ry0, fy, 0.74), th);
    return gArrow(a.x, a.y, b.x, b.y, NAVY, 12, arrowsP, key);
  };

  const W = ppfPt(0.74 * PW, 0.92 * PH, 0.92);        // a point beyond the current frontier

  return (
    <React.Fragment>
      <Card />
      <Header text="Production Possibilities · Consumption vs. Investment" opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {axesSvg(axisP, headP)}

        {/* attainable region — current, then expands to the future frontier */}
        <path d={ppfRegion(rx0, ry0)} fill={fillCur} opacity={0.16 * regionP} />
        <path d={ppfRegion(fx, fy)} fill={fillFut} opacity={0.16 * growP} />

        {/* future frontier (navy), grows / morphs out */}
        <path d={ppfPath(fx, fy)} fill="none" stroke={NAVY} strokeWidth={6} strokeLinecap="round"
              pathLength={1} strokeDasharray={1} strokeDashoffset={1 - growP} />

        {/* current frontier: navy at first, crossfades to gray as growth begins */}
        <path d={ppfPath(rx0, ry0)} fill="none" stroke={NAVY} strokeWidth={6} strokeLinecap="round"
              pathLength={1} strokeDasharray={1} strokeDashoffset={1 - curveP} opacity={1 - grayP} />
        <path d={ppfPath(rx0, ry0)} fill="none" stroke={COL.faint} strokeWidth={5} strokeLinecap="round" opacity={grayP} />

        {/* growth arrows */}
        {bandArrow(1.02, 'aU')}
        {bandArrow(0.34, 'aL')}

        {/* unattainable W point */}
        <g opacity={wP * (1 - wFade)}>
          <circle cx={W.x} cy={W.y} r={8} fill={COL.ink} />
        </g>

        {/* chosen point on the current frontier */}
        {dot(cPt.x, cPt.y, clamp(ptPp, 0, 1))}
      </svg>

      {/* axis titles */}
      <Lab x={PL + 20} y={132} color={COL.body} size={24} weight={700} opacity={headP}>Investment for the future</Lab>
      <Lab x={PR + 40} y={PB + 34} color={COL.body} size={24} weight={700} align="right" opacity={headP}>Consumption today</Lab>

      {/* region labels (phase 1) */}
      <Lab x={FX(0.13)} y={FY(0.15)} color="#8ebda3" size={32} weight={800} align="center" opacity={regionP * (1 - 0.5 * labelsP)} halo>Attainable</Lab>
      <Lab x={FX(0.60)} y={FY(0.82)} color={COL.body} size={31} weight={800} align="center" opacity={wP * (1 - wFade)} halo>Unattainable</Lab>
      <Lab x={W.x + 18} y={W.y} color={COL.ink} size={28} weight={800} italic font={GROT} opacity={wP * (1 - wFade)} halo>W</Lab>

      {/* current / future curve labels (phase 2) */}
      <Lab x={FX(0.045)} y={FY(0.36)} color={COL.faint} size={26} weight={800} opacity={labelsP} halo>Current<br />curve</Lab>
      <Lab x={FX(0.70)} y={FY(0.56)} color={NAVY} size={26} weight={800} opacity={labelsP} halo>Future<br />curve</Lab>

      {/* chosen point label */}
      <Lab x={cPt.x + 20} y={cPt.y - 18} color={NAVY} size={30} weight={800} italic font={GROT} opacity={ptPp} halo>{ptLabel}</Lab>

      <CaptionStack steps={[
        { start: 0.6, end: 3.2, kicker: 'The choice', color: COL.body, text: 'Every economy splits today’s output between consuming now and investing for the future.' },
        { start: 3.3, end: 5.5, kicker: 'The frontier', color: COL.blue, text: 'The frontier is the most it can produce — using all its resources.' },
        { start: 5.6, end: 9.5, kicker: 'Attainable?', color: '#8ebda3', text: 'On or inside the curve is attainable; beyond it — point W — is out of reach for now.' },
        { start: 9.6, end: 14.5, kicker: 'Growth', color: COL.blue, text: 'Investment builds future capacity, so the whole frontier can shift outward — making more attainable.' },
        { start: 14.6, end: 20.1, kicker: 'Consume today', color: COL.slate, text: 'Produce mostly for consumption now (point P), investing little — and the frontier creeps out only modestly.' },
        { start: 20.2, end: 26.9, kicker: 'Invest today', color: COL.blue, text: 'Shift toward investment (point F): less is consumed now, but next period’s frontier leaps much further out.' },
        { start: 27.0, end: 36, kicker: 'The trade-off', color: COL.green, text: 'More consumption today means slower growth; more investment today means a bigger frontier tomorrow.' },
      ]} />
    </React.Fragment>
  );
}

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  AGGREGATE DEMAND / AGGREGATE SUPPLY SERIES                                ║
// ╚══════════════════════════════════════════════════════════════════════════╝
// All AD-AS scenes share one config-driven layout, ADASScene(cfg).
// Potential output Qf (LRAS) sits at x = 0.5. In plot fractions:
//   AD:   y = 1 - x + a     SRAS: y = x - s     (a, s = horizontal shifts)
//   so equilibrium is x = (1 + a + s) / 2, y = (1 + a - s) / 2.
// cfg:
//   title, captions, draw: { axis, lras, sras, ad, eq }  draw-in windows [start, end]
//   ad / as:  { base, moves: [[start, end, delta], …] }
//   prices / qtys:  [{ at, text, color, in, dim }]        axis labels
//   arrows:   [{ dir: 'v' | 'h', from, to, color, in, out }]
//   gap:      { label, color, in, out }                   follows the live equilibrium
//   svg(t) / html(t):  optional extras for one scene
const QF = 0.5;
const adLine = (a) => { const xa = Math.max(0.04 + a, 0.012), xb = Math.min(0.96 + a, 1);
  return { x1: FX(xa), y1: FY(1 + a - xa), x2: FX(xb), y2: FY(1 + a - xb) }; };
const asLine = (s) => { const xa = Math.max(0.06 + s, 0.012), xb = Math.min(0.96 + s, 1);
  return { x1: FX(xa), y1: FY(xa - s), x2: FX(xb), y2: FY(xb - s) }; };
const fadeWin = (t, a, b) => prog(t, a, a + 0.9, Easing.easeOutCubic) * (b == null ? 1 : 1 - prog(t, b, b + 0.8));
const moved = (t, c) => c.moves.reduce((v, m) => v + m[2] * prog(t, m[0], m[1], Easing.easeInOutCubic), c.base);

// Typeset "Qf", "Qc", "Pc", "Wc" and "Lc" in captions with a true subscript, matching the axis labels.
const withQf = (text) => text.split(/\b([QPWL][fc])\b/).map((part, i) => i % 2 === 0 ? part
  : <span key={i}>{part[0]}<sub style={{ fontSize: '0.62em', lineHeight: 0 }}>{part[1]}</sub></span>);

function ADASScene(cfg) {
  const t = useTime();
  const dr = cfg.draw;
  const axisP = prog(t, ...dr.axis, Easing.easeInOutCubic);
  const headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  const lrP = prog(t, ...dr.lras, Easing.easeInOutCubic);
  const srP = prog(t, ...dr.sras, Easing.easeInOutCubic);
  const adP = prog(t, ...dr.ad, Easing.easeInOutCubic);
  const eqP = prog(t, ...dr.eq, Easing.easeOutCubic);

  const adc = cfg.ad || { base: 0, moves: [] }, asc = cfg.as || { base: 0, moves: [] };
  const a = moved(t, adc), s = moved(t, asc);
  const x = (1 + a + s) / 2, y = (1 + a - s) / 2;
  const ex = FX(x), ey = FY(y);

  // One family of curves: the original (fades to a dotted ghost) plus a moving copy.
  const family = (c, now, lineOf, color, p, name) => {
    const first = c.moves.length ? c.moves[0][0] : 1e9;
    const nameAt = c.nameAt || first + 1.1;
    const ghost = prog(t, first, first + 0.9);
    const o = lineOf(c.base), n = lineOf(now);
    const vis = clamp(p * 8, 0, 1);
    const nameOp = prog(p, 0.75, 1);
    const hasMoved = t >= first;
    return {
      svg: (
        <g key={name}>
          <Seg {...o} stroke={color} w={5} p={p} opacity={(1 - 0.6 * ghost) * vis} dash={ghost > 0.55 ? '2 12' : undefined} />
          {hasMoved && <Seg {...n} stroke={color} w={5} />}
        </g>
      ),
      html: (
        <React.Fragment key={name}>
          <Lab x={o.x2 + (c.nameLeft ? -36 : 14)} align={c.nameLeft ? 'right' : 'left'} y={o.y2 + (c.nameLeft ? -2 : name === 'AD' ? -10 : -2)} color={color} size={30} weight={700} italic font={GROT}
               opacity={nameOp * (1 - 0.45 * ghost)} halo>{hasMoved ? name + '₀' : name}</Lab>
          <Lab x={n.x2 + 14} y={n.y2 + (name === 'AD' ? -10 : -2)} color={color} size={30} weight={700} italic font={GROT}
               opacity={prog(t, nameAt, nameAt + 0.9)} halo>{name + '₁'}</Lab>
        </React.Fragment>
      ),
    };
  };
  const AD = family(adc, a, adLine, COL.red, adP, 'AD');
  const AS = family(asc, s, asLine, COL.blue, srP, 'SRAS');

  const g = cfg.gap;
  const gapP = g ? fadeWin(t, g.in, g.out) : 0;
  const gapW = Math.abs(ex - FX(QF));
  const gapLive = gapP * clamp((gapW - 30) / 40, 0, 1);
  const gL = Math.min(ex, FX(QF)), gR = Math.max(ex, FX(QF));
  const axisLabel = (l, i, vertical) => {
    const op = fadeWin(t, l.in);
    const dim = l.dim != null && t >= l.dim;
    return (
      <Lab key={(vertical ? 'p' : 'q') + i} x={vertical ? PL - 16 : FX(l.at)} y={vertical ? FY(l.at) : PB + 30}
           color={dim ? COL.faint : l.color} size={26} weight={dim ? 700 : 800} align={vertical ? 'right' : 'center'} opacity={op} halo>{l.text}</Lab>
    );
  };

  return (
    <React.Fragment>
      <Card />
      <Header text={cfg.title} opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" role="img" aria-label={cfg.title}
           style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {g && <rect x={gL} y={FY(0.97)} width={gapW} height={PB - FY(0.97)} fill={g.color} opacity={0.1 * gapP} />}
        {axesSvg(axisP, headP)}
        <Seg x1={FX(QF)} y1={PB} x2={FX(QF)} y2={FY(0.97)} stroke={NAVY} w={5} p={lrP} opacity={clamp(lrP * 8, 0, 1)} cap="butt" />
        {AS.svg}
        {AD.svg}
        {cfg.prices.map((l, i) => l.dim != null &&
          <line key={'gp' + i} x1={PL} y1={FY(l.at)} x2={FX(l.gx)} y2={FY(l.at)} stroke={COL.faint} strokeWidth={2.5}
                strokeDasharray="6 8" opacity={0.6 * prog(t, l.dim, l.dim + 0.8)} />)}
        {guides(ex, ey, COL.slate, eqP, 'live')}
        <g opacity={eqP}>
          <line x1={PL - 8} y1={ey} x2={PL + 8} y2={ey} stroke={COL.slate} strokeWidth={3} />
          <line x1={ex} y1={PB - 8} x2={ex} y2={PB + 8} stroke={COL.slate} strokeWidth={3} />
        </g>
        {cfg.svg && cfg.svg(t)}
        {dot(ex, ey, eqP)}
        {cfg.arrows.map((r, i) => (
          <g key={'ar' + i} opacity={fadeWin(t, r.in, r.out)}>
            {r.dir === 'v' ? vArrow(PL + 24, FY(r.from), FY(r.to), r.color) : hArrow(PB - 20, FX(r.from), FX(r.to), r.color)}
          </g>
        ))}
        {g && <g opacity={gapLive}>{doubleArrow(PB + 62, gL, gR, g.color, 1)}</g>}
      </svg>

      <Lab x={PL + 22} y={132} color={COL.body} size={24} weight={700} opacity={headP}>Price level</Lab>
      <Lab x={PR + 40} y={PB + 30} color={COL.body} size={24} weight={700} align="right" opacity={headP}>Real GDP</Lab>
      <Lab x={FX(QF)} y={FY(0.97) - 24} color={NAVY} size={30} weight={700} italic align="center" font={GROT} opacity={prog(lrP, 0.75, 1)} halo>LRAS</Lab>
      <Lab x={FX(QF)} y={PB + 30} color={NAVY} size={26} weight={800} align="center" opacity={prog(lrP, 0.1, 0.5)} halo>{subSym('Q', 'f')}</Lab>
      {AS.html}
      {AD.html}
      {cfg.prices.map((l, i) => axisLabel(l, i, true))}
      {cfg.qtys.map((l, i) => axisLabel(l, i, false))}
      {g && <Lab x={gR + 18} y={PB + 62} color={g.color} size={26} weight={800} opacity={gapLive} halo>{g.label}</Lab>}
      {cfg.html && cfg.html(t)}
      <CaptionStack steps={cfg.captions.map((c) => ({ ...c, balance: true, text: withQf(c.text) }))} />
    </React.Fragment>
  );
}

const AS_SHIFT = 0.26;   // every full shift in the series is this wide, so E moves by 0.13

// ── 1 · NEGATIVE DEMAND SHOCK ────────────────────────────────────────────────
function SceneAdShock() {
  return ADASScene({
    title: 'AD-AS · A Negative Demand Shock',
    draw: { axis: [0.6, 2.2], lras: [4.7, 6.1], sras: [9.2, 10.6], ad: [13.7, 15.1], eq: [18.2, 19.2] },
    ad: { base: 0, moves: [[27.2, 29.8, -AS_SHIFT]] },
    prices: [
      { at: 0.5, gx: 0.5, text: 'P₀*', color: COL.slate, in: 18.2, dim: 27.2 },
      { at: 0.37, text: 'P₁*', color: COL.amber, in: 29.2 },
    ],
    qtys: [{ at: 0.37, text: 'Q₁*', color: COL.amber, in: 29.2 }],
    arrows: [
      { dir: 'v', from: 0.5, to: 0.38, color: COL.amber, in: 31.8 },
      { dir: 'h', from: 0.5, to: 0.38, color: COL.amber, in: 31.8 },
    ],
    gap: { label: 'Recessionary gap', color: COL.amber, in: 36.4 },
    captions: [
      { start: 0.6, end: 4.6, kicker: 'The whole economy', color: COL.body, text: 'Now the axes measure the economy as a whole: the price level and real GDP.' },
      { start: 4.7, end: 9.1, kicker: 'Long-run supply', color: NAVY, text: 'LRAS is vertical at Qf, the output the economy produces at full employment.' },
      { start: 9.2, end: 13.6, kicker: 'Short-run supply', color: COL.blue, text: 'SRAS slopes upward because wages and other input costs are slow to adjust.' },
      { start: 13.7, end: 18.1, kicker: 'Aggregate demand', color: COL.red, text: 'AD is total spending by households, firms, government, and foreign buyers.' },
      { start: 18.2, end: 22.6, kicker: 'Equilibrium', color: COL.slate, text: 'All three curves meet at price level P₀*, so the economy starts at full employment.' },
      { start: 22.7, end: 27.1, kicker: 'A shock', color: COL.amber, text: 'Consumer confidence collapses, and households cut back on spending.' },
      { start: 27.2, end: 31.7, kicker: 'The shift', color: COL.red, text: 'Less is purchased at every price level, so AD shifts left from AD₀ to AD₁.' },
      { start: 31.8, end: 36.3, kicker: 'The result', color: COL.amber, text: 'Both fall: the price level drops to P₁* and real GDP drops to Q₁*.' },
      { start: 36.4, end: 43, kicker: 'Recessionary gap', color: COL.amber, text: 'Output is now below potential. The shortfall shows up as cyclical unemployment.' },
    ],
  });
}

// ── 2 · ADVERSE SUPPLY SHOCK ─────────────────────────────────────────────────
function SceneAsShock() {
  return ADASScene({
    title: 'AD-AS · An Adverse Supply Shock',
    draw: { axis: [0.6, 1.8], lras: [1.8, 2.8], sras: [2.6, 3.6], ad: [3.4, 4.4], eq: [5.4, 6.4] },
    as: { base: 0, moves: [[14.8, 17.4, -AS_SHIFT]] },
    prices: [
      { at: 0.5, gx: 0.5, text: 'P₀*', color: COL.slate, in: 5.4, dim: 14.8 },
      { at: 0.63, text: 'P₁*', color: COL.amber, in: 16.8 },
    ],
    qtys: [{ at: 0.37, text: 'Q₁*', color: COL.amber, in: 16.8 }],
    arrows: [
      { dir: 'v', from: 0.5, to: 0.62, color: COL.amber, in: 19.6 },
      { dir: 'h', from: 0.5, to: 0.38, color: COL.amber, in: 24.2 },
    ],
    gap: { label: 'Output below potential', color: COL.amber, in: 24.2 },
    captions: [
      { start: 0.6, end: 5.3, kicker: 'The economy', color: COL.body, text: 'Aggregate demand, short-run supply, and long-run supply at full employment.' },
      { start: 5.4, end: 9.9, kicker: 'Equilibrium', color: COL.slate, text: 'The economy starts at price level P₀*, producing its potential output Qf.' },
      { start: 10.0, end: 14.7, kicker: 'A shock', color: COL.amber, text: 'Oil prices spike. Production costs rise for firms across the economy.' },
      { start: 14.8, end: 19.5, kicker: 'The shift', color: COL.blue, text: 'Firms supply less at every price level, so SRAS shifts left to SRAS₁.' },
      { start: 19.6, end: 24.1, kicker: 'Inflation', color: COL.amber, text: 'The price level rises to P₁*. This is cost-push inflation.' },
      { start: 24.2, end: 28.9, kicker: 'Stagnation', color: COL.amber, text: 'At the same time, real GDP falls to Q₁* and unemployment rises.' },
      { start: 29.0, end: 33.7, kicker: 'Stagflation', color: COL.ink, text: 'Higher prices and lower output together are called stagflation.' },
      { start: 33.8, end: 41, kicker: 'The dilemma', color: COL.indigo, text: 'Raising AD restores output but adds inflation. Lowering AD eases inflation but deepens the slump.' },
    ],
  });
}

// ── 3 · CLOSING A RECESSIONARY GAP (fiscal and monetary versions) ────────────
const RECESSION = {
  draw: { axis: [0.6, 1.8], lras: [1.8, 2.8], sras: [2.6, 3.6], ad: [3.4, 4.4], eq: [4.6, 5.6] },
  open: [
    { start: 0.6, end: 5.3, kicker: 'A recession', color: COL.body, text: 'Aggregate demand is weak, so the economy settles below full employment.' },
    { start: 5.4, end: 10.1, kicker: 'Recessionary gap', color: COL.amber, text: 'Real GDP is only Q₀*, short of potential output Qf.' },
  ],
};
const recessionLabels = (move, done) => ({
  prices: [
    { at: 0.37, gx: 0.37, text: 'P₀*', color: COL.slate, in: 4.6, dim: move },
    { at: 0.5, text: 'P₁*', color: COL.green, in: done },
  ],
  qtys: [{ at: 0.37, text: 'Q₀*', color: COL.amber, in: 4.6, dim: move }],
});

function SceneFiscal() {
  const first = AS_SHIFT / 4;                         // MPC 0.75 → multiplier 4
  const yA = 0.17, x0 = 1 - AS_SHIFT - yA;            // where AD₀ crosses the arrow row
  return ADASScene({
    title: 'Expansionary Fiscal Policy',
    draw: RECESSION.draw,
    ...recessionLabels(15.2, 24.6),
    ad: { base: -AS_SHIFT, moves: [[15.2, 16.8, first], [21.0, 24.0, AS_SHIFT - first]], nameAt: 22.8, nameLeft: true },
    arrows: [
      { dir: 'v', from: 0.37, to: 0.49, color: COL.green, in: 27.2 },
      { dir: 'h', from: 0.37, to: 0.49, color: COL.green, in: 27.2 },
    ],
    gap: { label: 'Recessionary gap', color: COL.amber, in: 5.4 },
    svg: (t) => {
      const mid = adLine(-AS_SHIFT + first);
      return (
        <g>
          <Seg {...mid} stroke={COL.red} w={3} dash="2 10" opacity={0.6 * prog(t, 21, 21.8)} />
          <g opacity={fadeWin(t, 16.6)}>{hArrow(FY(yA), FX(x0) + 4, FX(x0 + first) - 3, COL.indigo)}</g>
          <g opacity={fadeWin(t, 23.6)}>{hArrow(FY(yA), FX(x0 + first) + 4, FX(x0 + AS_SHIFT) - 5, COL.indigo)}</g>
        </g>
      );
    },
    html: (t) => (
      <React.Fragment>
        <Lab x={FX(x0) - 8} y={FY(yA) + 1} color={COL.indigo} size={23} weight={800} align="right" opacity={fadeWin(t, 16.6)} halo>ΔG</Lab>
        <Lab x={FX(x0 + first + (AS_SHIFT - first) / 2 + 0.068)} y={FY(yA) + 32} color={COL.indigo} size={23} weight={800} align="center" opacity={fadeWin(t, 23.6)} halo>Multiplier</Lab>
      </React.Fragment>
    ),
    captions: [
      ...RECESSION.open,
      { start: 10.2, end: 15.1, kicker: 'The policy', color: COL.ink, text: 'Government can respond by raising its spending, cutting taxes, or both.' },
      { start: 15.2, end: 20.9, kicker: 'New spending', color: COL.indigo, text: 'Suppose spending rises by ΔG. AD first shifts right by that amount.' },
      { start: 21.0, end: 27.1, kicker: 'The multiplier', color: COL.indigo, text: 'That income gets spent again and again. With an MPC of 0.75, the full shift is 4 times ΔG.' },
      { start: 27.2, end: 32.3, kicker: 'The result', color: COL.green, text: 'Output returns to Qf and the gap closes, while the price level rises to P₁*.' },
      { start: 32.4, end: 40, kicker: 'Keep in mind', color: COL.slate, text: 'Rising prices absorb part of the shift, and lags or crowding out can weaken it further.' },
    ],
  });
}

const CHAIN = [
  { at: 10.6, text: 'Fed buys securities' }, { at: 15.6, text: 'Interest rates fall' },
  { at: 20.4, text: 'Investment rises' }, { at: 25.2, text: 'AD shifts right' },
];
function SceneMonetary() {
  return ADASScene({
    title: 'Expansionary Monetary Policy',
    draw: RECESSION.draw,
    ...recessionLabels(25.2, 27.4),
    ad: { base: -AS_SHIFT, moves: [[25.2, 28.0, AS_SHIFT]] },
    arrows: [
      { dir: 'v', from: 0.37, to: 0.49, color: COL.green, in: 30.0 },
      { dir: 'h', from: 0.37, to: 0.49, color: COL.green, in: 30.0 },
    ],
    gap: { label: 'Recessionary gap', color: COL.amber, in: 5.4 },
    // The transmission mechanism, lit up one link at a time under the card.
    html: (t) => (
      <div style={{ position: 'absolute', left: 0, width: 1400, top: 818, transform: 'translateY(-50%)', display: 'flex',
        justifyContent: 'center', alignItems: 'center', gap: 14, fontFamily: SANS, fontSize: 23, fontWeight: 700, whiteSpace: 'nowrap' }}>
        {CHAIN.map((c, i) => {
          const op = fadeWin(t, c.at);
          return (
            <React.Fragment key={i}>
              {i > 0 && <span style={{ color: COL.body, opacity: op }}>→</span>}
              <span style={{ opacity: op, color: i === 3 ? COL.red : COL.indigo, background: (i === 3 ? COL.red : COL.indigo) + '12',
                padding: '6px 16px', borderRadius: 10 }}>{c.text}</span>
            </React.Fragment>
          );
        })}
      </div>
    ),
    captions: [
      ...RECESSION.open,
      { start: 10.2, end: 15.1, kicker: 'The policy', color: COL.ink, text: 'The Federal Reserve eases policy to push the federal funds rate lower.' },
      { start: 15.2, end: 19.9, kicker: 'Interest rates', color: COL.indigo, text: 'Lower short-term rates pull down borrowing costs throughout the economy.' },
      { start: 20.0, end: 24.7, kicker: 'Spending', color: COL.indigo, text: 'Cheaper credit makes more business projects and big purchases worthwhile.' },
      { start: 24.8, end: 29.9, kicker: 'The shift', color: COL.red, text: 'With the multiplier at work, AD shifts right from AD₀ to AD₁.' },
      { start: 30.0, end: 34.9, kicker: 'The result', color: COL.green, text: 'Output returns to Qf and the gap closes, while the price level rises to P₁*.' },
      { start: 35.0, end: 42, kicker: 'Keep in mind', color: COL.slate, text: 'These effects can take a year or more, and rates can only be cut so far.' },
    ],
  });
}

// ── 4 · LONG-RUN SELF-ADJUSTMENT ─────────────────────────────────────────────
function SceneLongRun() {
  return ADASScene({
    title: 'From the Short Run to the Long Run',
    draw: { axis: [0.6, 1.8], lras: [1.8, 2.8], sras: [2.6, 3.6], ad: [3.4, 4.4], eq: [4.6, 5.6] },
    ad: { base: 0, moves: [[10.2, 12.8, AS_SHIFT]] },
    as: { base: 0, moves: [[25.0, 28.6, -AS_SHIFT]] },
    prices: [
      { at: 0.5, gx: 0.5, text: 'P₀*', color: COL.slate, in: 4.6, dim: 10.2 },
      { at: 0.63, gx: 0.63, text: 'P₁*', color: COL.indigo, in: 12.2, dim: 25.0 },
      { at: 0.76, text: 'P₂*', color: COL.green, in: 28.0 },
    ],
    qtys: [{ at: 0.63, text: 'Q₁*', color: COL.indigo, in: 12.2, dim: 25.0 }],
    arrows: [
      { dir: 'v', from: 0.5, to: 0.62, color: COL.indigo, in: 13.4, out: 24.2 },
      { dir: 'h', from: 0.5, to: 0.62, color: COL.indigo, in: 13.4, out: 24.2 },
      { dir: 'v', from: 0.63, to: 0.75, color: COL.green, in: 30.0 },
      { dir: 'h', from: 0.63, to: 0.51, color: COL.green, in: 30.0 },
    ],
    gap: { label: 'Inflationary gap', color: COL.indigo, in: 15.4 },
    captions: [
      { start: 0.6, end: 5.3, kicker: 'Starting point', color: COL.body, text: 'The economy begins at full employment, with output at Qf and price level P₀*.' },
      { start: 5.4, end: 10.1, kicker: 'A demand boom', color: COL.amber, text: 'Now spending surges, perhaps from rising exports or strong confidence.' },
      { start: 10.2, end: 15.3, kicker: 'The short run', color: COL.red, text: 'AD shifts right. The price level rises to P₁* and output rises to Q₁*.' },
      { start: 15.4, end: 20.1, kicker: 'Inflationary gap', color: COL.indigo, text: 'Output is above potential. Firms can do this because wages have not caught up yet.' },
      { start: 20.2, end: 24.9, kicker: 'Wages catch up', color: COL.amber, text: 'Over time, workers negotiate higher wages to match higher prices, so costs rise.' },
      { start: 25.0, end: 29.9, kicker: 'The adjustment', color: COL.blue, text: 'Higher costs shift SRAS left until output is back at Qf.' },
      { start: 30.0, end: 34.9, kicker: 'The long run', color: COL.green, text: 'Output is back where it started, but the price level is higher at P₂*.' },
      { start: 35.0, end: 42, kicker: 'The takeaway', color: COL.ink, text: 'Demand moves output in the short run. In the long run, it only moves prices.' },
    ],
  });
}

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  MACRO SERIES · scenes with real-unit scales and multi-panel layouts       ║
// ╚══════════════════════════════════════════════════════════════════════════╝
// scaleFor(left, top, width, height, xMax, yMax) maps data values to canvas px.
const scaleFor = (L, T0, W, H, xm = 1, ym = 1) => ({ L, T: T0, W, H, B: T0 + H, R: L + W,
  X: (v) => L + (v / xm) * W, Y: (v) => T0 + H - (v / ym) * H });
const mainScale = (xm, ym) => scaleFor(PL, PT, PW, PH, xm, ym);
const io = (t, a, b) => prog(t, a, b, Easing.easeInOutCubic);

// Text label in canvas px. o: Lab props plus `o` for opacity.
const tx = (x, y, text, o = {}) => (
  <Lab x={x} y={y} color={o.color || COL.slate} size={o.size || 26} weight={o.weight || 800} align={o.align || 'center'}
       italic={o.italic} font={o.font} opacity={o.o == null ? 1 : o.o} halo>{text}</Lab>);
const curveName = (x, y, text, color, o, align = 'left') => tx(x, y, text, { color, o, align, size: 30, weight: 700, italic: true, font: GROT });

// Straight line between two data points on scale s, drawn in by p.
const ln = (s, a, b, color, p = 1, o = {}) => (
  <Seg x1={s.X(a[0])} y1={s.Y(a[1])} x2={s.X(b[0])} y2={s.Y(b[1])} stroke={color} w={o.w || 5} p={p}
       opacity={clamp(p * 8, 0, 1) * (o.o == null ? 1 : o.o)} dash={o.dash} cap={o.cap || 'round'} />);
// y = f(x) traced from x0 to x1.
function Trace({ s, f, x0, x1, color, p = 1, w = 5 }) {
  const n = 120, pts = [];
  for (let i = 0; i <= n; i++) { const v = x0 + ((x1 - x0) * i) / n; pts.push(`${s.X(v).toFixed(1)} ${s.Y(f(v)).toFixed(1)}`); }
  return <path d={'M' + pts.join('L')} fill="none" stroke={color} strokeWidth={w} strokeLinejoin="round" pathLength={1}
    strokeDasharray={1} strokeDashoffset={1 - p} opacity={clamp(p * 8, 0, 1)} />;
}
// Dashed guides from a data point to the axes ('h', 'v' or both).
const gd = (s, x, y, o = 1, color = COL.slate, which = 'hv') => (
  <g opacity={o} stroke={color} strokeWidth={2.5} strokeDasharray="6 8">
    {which.includes('h') && <line x1={s.L} y1={s.Y(y)} x2={s.X(x)} y2={s.Y(y)} />}
    {which.includes('v') && <line x1={s.X(x)} y1={s.Y(y)} x2={s.X(x)} y2={s.B} />}
  </g>);
const pip = (x, y, o = 1, fill = COL.ink) => (
  <g opacity={o}><circle cx={x} cy={y} r={10} fill="#fff" stroke={fill} strokeWidth={3} /><circle cx={x} cy={y} r={5} fill={fill} /></g>);
const poly = (s, pts, fill, o) => <polygon points={pts.map((q) => `${s.X(q[0])},${s.Y(q[1])}`).join(' ')} fill={fill} opacity={o} />;
// Small axes for one panel.
const panelAxes = (s, o) => (
  <g opacity={o}>
    <path d={`M${s.L} ${s.T - 14}V${s.B}H${s.R + 14}`} fill="none" stroke={COL.axis} strokeWidth={3} />
    <polygon points={`${s.L - 7},${s.T - 12} ${s.L},${s.T - 28} ${s.L + 7},${s.T - 12}`} fill={COL.axis} />
    <polygon points={`${s.R + 12},${s.B - 7} ${s.R + 28},${s.B} ${s.R + 12},${s.B + 7}`} fill={COL.axis} />
  </g>);

// Card, title, axes, svg layer, labels, captions.
function Stage({ title, xt, yt, svg, captions, children }) {
  const t = useTime();
  const axisP = io(t, 0.6, 2.0), headP = clamp((axisP - 0.85) / 0.15, 0, 1);
  return (
    <React.Fragment>
      <Card />
      <Header text={title} opacity={headP} />
      <svg width="1400" height="1000" viewBox="0 0 1400 1000" role="img" aria-label={title}
           style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {xt && axesSvg(axisP, headP)}
        {svg}
      </svg>
      {xt && <Lab x={PL + 22} y={132} color={COL.body} size={24} weight={700} opacity={headP}>{yt}</Lab>}
      {xt && <Lab x={PR + 40} y={PB + 62} color={COL.body} size={24} weight={700} align="right" opacity={headP}>{xt}</Lab>}
      {children}
      <CaptionStack steps={captions.map(([start, end, kicker, color, text]) => ({ start, end, kicker, color, text: withQf(text), balance: true }))} />
    </React.Fragment>
  );
}

// ── MONEY MARKET → INVESTMENT → AD (Ch. 14) ──────────────────────────────────
function SceneMoneyMarket() {
  const t = useTime();
  const A = scaleFor(200, 215, 270, 420), B = scaleFor(570, 215, 270, 420), C = scaleFor(940, 215, 270, 420);
  const f = (x) => 0.95 - 0.9 * x, inv = (y) => (0.95 - y) / 0.9;
  const ax = io(t, 0.6, 1.8), md = io(t, 4.7, 5.9), msP = io(t, 5.9, 7.0), e1 = fadeWin(t, 7.0);
  const mv = io(t, 15.0, 17.4), m = 0.36 + 0.28 * mv, i = f(m), i0 = f(0.36), i1 = f(0.64);
  const idP = io(t, 10.2, 11.5), e2 = fadeWin(t, 11.4), inv2 = io(t, 20.4, 22.6), iB = i0 + (i1 - i0) * inv2;
  const adP = io(t, 25.2, 26.4), e3 = fadeWin(t, 26.2), sh = io(t, 27.6, 30.0), a = -0.26 + 0.26 * sh;
  const x3 = (1 + a) / 2, G = COL.green;
  return (
    <Stage title="Monetary Policy · From Money to GDP" svg={
      <g>
        {[A, B, C].map((s, k) => <g key={k}>{panelAxes(s, ax)}</g>)}
        {ln(A, [0.03, f(0.03)], [0.96, f(0.96)], COL.red, md)}
        {ln(A, [0.36, 0], [0.36, 0.95], COL.blue, msP, { o: 1 - 0.6 * mv, dash: mv > 0.05 ? '2 12' : undefined })}
        {mv > 0 && ln(A, [m, 0], [m, 0.95], COL.blue)}
        {gd(A, 0.36, i0, e1 * (mv > 0 ? 0.45 : 0), COL.slate, 'h')}{gd(A, m, i, e1, COL.slate, 'h')}
        {pip(A.X(m), A.Y(i), e1)}
        {ln(B, [0.03, f(0.03)], [0.96, f(0.96)], COL.indigo, idP)}
        {gd(B, 0.36, i0, e2 * (inv2 > 0 ? 0.45 : 0))}{gd(B, inv(iB), iB, e2)}
        {pip(B.X(inv(iB)), B.Y(iB), e2)}
        <g opacity={fadeWin(t, 23)}>{hArrow(B.B - 18, B.X(0.36) + 4, B.X(0.64) - 4, G)}</g>
        <g opacity={fadeWin(t, 17.6)}>{vArrow(A.L + 20, A.Y(i0), A.Y(i1) - 4, G)}</g>
        {ln(C, [0.5, 0], [0.5, 0.95], NAVY, adP, { cap: 'butt' })}
        {ln(C, [0.05, 0.05], [0.93, 0.93], COL.blue, adP)}
        {ln(C, [0.02, 0.72], [0.7, 0.04], COL.red, adP, { o: 1 - 0.6 * sh, dash: sh > 0.05 ? '2 12' : undefined })}
        {sh > 0 && ln(C, [Math.max(0.02, 0.04 + a), 1 + a - Math.max(0.02, 0.04 + a)], [0.96 + a, 0.04], COL.red)}
        {gd(C, x3, x3, e3)}{pip(C.X(x3), C.Y(x3), e3)}
        <g opacity={fadeWin(t, 30.2)}>{hArrow(C.B - 18, C.X(0.37) + 3, C.X(0.5) - 4, G)}</g>
      </g>}
      captions={[
        [0.6, 4.6, 'Three linked graphs', COL.body, 'Follow one Federal Reserve decision from money, to investment, to the whole economy.'],
        [4.7, 10.1, 'The money market', COL.blue, 'Money demand slopes down. Money supply is set by the Fed. They meet at interest rate i₀.'],
        [10.2, 14.9, 'Investment demand', COL.indigo, 'At that interest rate, businesses choose to invest I₀.'],
        [15.0, 20.3, 'The Fed acts', COL.blue, 'The Fed increases the money supply, and the interest rate falls to i₁.'],
        [20.4, 25.1, 'Investment responds', COL.indigo, 'At the lower rate, more projects pay off, so investment rises to I₁.'],
        [25.2, 30.1, 'Aggregate demand', COL.red, 'More investment, plus the multiplier, shifts AD to the right.'],
        [30.2, 35.0, 'The result', G, 'Real GDP rises toward potential output Qf, and the price level rises too.'],
        [35.1, 43, 'In practice', COL.slate, 'Today the Fed steers rates mostly with the interest it pays on reserves. The later links are the same.'],
      ]}>
      {[[A, 'Money market', 'Interest rate', 'Money'], [B, 'Investment', 'Interest rate', 'Investment'], [C, 'AD-AS', 'Price level', 'Real GDP']].map(([s, h, y, x], k) => (
        <React.Fragment key={k}>
          {tx(s.L + s.W / 2 - 4, 128, h, { size: 25, o: ax, color: COL.ink })}
          {tx(s.L + 14, 172, y, { size: 21, weight: 700, align: 'left', color: COL.body, o: ax })}
          {tx(s.R + 26, s.B + 68, x, { size: 21, weight: 700, align: 'right', color: COL.body, o: ax })}
        </React.Fragment>))}
      {curveName(A.X(0.86) + 10, A.Y(f(0.86)) - 20, 'MD', COL.red, prog(md, 0.7, 1))}
      {curveName(A.X(0.36), A.Y(1) - 4, mv > 0 ? 'MS₀' : 'MS', COL.blue, prog(msP, 0.7, 1) * (1 - 0.45 * mv), 'center')}
      {curveName(A.X(0.64) + 6, A.Y(1) - 4, 'MS₁', COL.blue, prog(t, 16.4, 17.2), 'center')}
      {curveName(B.X(0.86) + 10, B.Y(f(0.86)) - 20, 'ID', COL.indigo, prog(idP, 0.7, 1))}
      {tx(A.L - 12, A.Y(i0), 'i₀', { align: 'right', o: e1, color: mv > 0 ? COL.faint : COL.slate })}
      {tx(A.L - 12, A.Y(i1), 'i₁', { align: 'right', o: fadeWin(t, 17.0), color: G })}
      {tx(B.L - 12, B.Y(i0), 'i₀', { align: 'right', o: e2, color: inv2 > 0 ? COL.faint : COL.slate })}
      {tx(B.L - 12, B.Y(i1), 'i₁', { align: 'right', o: fadeWin(t, 22.2), color: G })}
      {tx(B.X(0.36), B.B + 28, 'I₀', { o: e2, color: inv2 > 0 ? COL.faint : COL.slate })}
      {tx(B.X(0.64), B.B + 28, 'I₁', { o: fadeWin(t, 22.2), color: G })}
      {curveName(C.X(0.5), C.Y(1) - 4, 'LRAS', NAVY, prog(adP, 0.7, 1), 'center')}
      {curveName(C.X(0.9) + 6, C.Y(1) - 4, 'SRAS', COL.blue, prog(adP, 0.7, 1), 'center')}
      {curveName(C.X(0.615), C.Y(0.155), sh > 0 ? 'AD₀' : 'AD', COL.red, prog(adP, 0.7, 1) * (1 - 0.45 * sh))}
      {curveName(C.X(0.86), C.Y(0.23), 'AD₁', COL.red, prog(t, 29.2, 30.0))
      }{tx(C.L - 12, C.Y(0.37), 'P₀', { align: 'right', o: e3, color: sh > 0 ? COL.faint : COL.slate })}{tx(C.L - 12, C.Y(0.5), 'P₁', { align: 'right', o: prog(t, 29.2, 30.0), color: G })}
      {tx(C.X(0.36) - 8, C.B + 28, 'Q₀', { o: e3, color: sh > 0 ? COL.faint : COL.slate })}
      {tx(C.X(0.5) + 6, C.B + 28, subSym('Q', 'f'), { o: prog(adP, 0.3, 0.7), color: NAVY })}
    </Stage>
  );
}

// ── PHILLIPS CURVE (Ch. 17) ──────────────────────────────────────────────────
function ScenePhillips() {
  const t = useTime(), s = mainScale(10, 8.6);
  const p0 = io(t, 4.7, 6.2), eA = fadeWin(t, 8.8), toB = io(t, 14.0, 16.2), up = io(t, 24.0, 26.6), lr = io(t, 29.0, 30.6);
  const u = 5 - 2 * toB + 2 * up, pi = 3 + 2 * toB;
  return (
    <Stage title="The Phillips Curve · Short Run and Long Run" xt="Unemployment rate" yt="Inflation rate" svg={
      <g>
        {ln(s, [5, 0], [5, 8.2], NAVY, lr, { cap: 'butt' })}
        {ln(s, [0.4, 7.6], [7.7, 0.3], COL.red, p0, { o: 1 - 0.6 * up, dash: up > 0.05 ? '2 12' : undefined })}
        {up > 0 && ln(s, [Math.max(0.4, 1.6 * up), 8 + 2 * up - Math.max(0.4, 1.6 * up)], [7.7 + 2 * up, 0.3], COL.red)}
        {gd(s, 5, 3, eA * (toB > 0 ? 0.45 : 0))}{gd(s, 3, 5, up > 0 ? 0.45 : 0)}{gd(s, u, pi, eA)}
        {pip(s.X(5), s.Y(3), toB > 0 ? 0.55 : 0)}{pip(s.X(3), s.Y(5), up > 0 ? 0.55 : 0)}
        {dot(s.X(u), s.Y(pi), eA)}
      </g>}
      captions={[
        [0.6, 4.6, 'Two problems, one graph', COL.body, 'Inflation is on the vertical axis and unemployment is on the horizontal.'],
        [4.7, 8.7, 'The short-run curve', COL.red, 'The short-run Phillips curve slopes down: lower unemployment comes with higher inflation.'],
        [8.8, 13.9, 'Starting point A', COL.slate, 'Suppose unemployment is at its natural rate of 5%, and everyone expects 3% inflation.'],
        [14.0, 18.9, 'Demand rises to B', COL.amber, 'Policymakers boost demand. Unemployment falls to 3%, but inflation climbs to 5%.'],
        [19.0, 23.9, 'Expectations adjust', COL.amber, 'Workers and firms come to expect 5% inflation and build it into wages and prices.'],
        [24.0, 28.9, 'The curve shifts to C', COL.red, 'The short-run curve shifts up. Unemployment returns to 5%, but inflation stays at 5%.'],
        [29.0, 33.9, 'The long run', NAVY, 'Points A and C share the natural rate, so the long-run Phillips curve is vertical.'],
        [34.0, 42, 'The takeaway', COL.ink, 'The trade-off is temporary. In the long run, only the inflation rate has changed.'],
      ]}>
      {curveName(s.X(7.7) + 14, s.Y(0.3) - 14, up > 0 ? 'SRPC₀' : 'SRPC', COL.red, prog(p0, 0.75, 1) * (1 - 0.45 * up))}
      {curveName(s.X(9.0) + 24, s.Y(1.0) - 26, 'SRPC₁', COL.red, prog(t, 25.6, 26.6))}
      {curveName(s.X(5), s.Y(8.2) - 24, 'LRPC', NAVY, prog(lr, 0.75, 1), 'center')}
      {tx(s.X(5) + 20, s.Y(3) - 22, 'A', { o: eA, align: 'left', size: 30 })}
      {tx(s.X(3) + 20, s.Y(5) - 24, 'B', { o: prog(t, 15.8, 16.4), align: 'left', size: 30, color: COL.amber })}
      {tx(s.X(5) + 20, s.Y(5) - 24, 'C', { o: prog(t, 26.2, 26.9), align: 'left', size: 30, color: COL.ink })}
      {tx(PL - 16, s.Y(3), '3%', { align: 'right', o: eA })}{tx(PL - 16, s.Y(5), '5%', { align: 'right', o: prog(t, 15.4, 16.2), color: COL.amber })}
      {tx(s.X(5), PB + 30, '5%', { o: eA, color: NAVY })}{tx(s.X(3), PB + 30, '3%', { o: prog(t, 15.4, 16.2), color: COL.amber })}
      {tx(s.X(5), PB + 62, 'Natural rate', { size: 22, o: eA, color: NAVY })}
    </Stage>
  );
}

// ── TARIFF (Ch. 19) ──────────────────────────────────────────────────────────
function SceneTariff() {
  const t = useTime(), s = mainScale(1, 1);
  const sp = io(t, 0.9, 2.2), eq = fadeWin(t, 5.0, 9.4), w = io(t, 9.6, 11.0), q = fadeWin(t, 11.6), im = fadeWin(t, 14.6);
  const tp = io(t, 19.6, 21.6), pr = 0.26 + 0.12 * tp, rev = fadeWin(t, 29.0), dwl = fadeWin(t, 33.8);
  const lo = pr, hi = 1 - pr, moved2 = t >= 19.6;
  return (
    <Stage title="The Effects of a Tariff" xt="Quantity" yt="Price" svg={
      <g>
        {poly(s, [[0.38, 0.26], [0.62, 0.26], [0.62, 0.38], [0.38, 0.38]], COL.green, 0.22 * rev)}
        {poly(s, [[0.26, 0.26], [0.38, 0.26], [0.38, 0.38]], COL.amber, 0.5 * dwl)}
        {poly(s, [[0.62, 0.26], [0.74, 0.26], [0.62, 0.38]], COL.amber, 0.5 * dwl)}
        {ln(s, [0.06, 0.06], [0.96, 0.96], COL.blue, sp)}{ln(s, [0.04, 0.96], [0.96, 0.04], COL.red, sp)}
        {gd(s, 0.5, 0.5, eq)}{dot(s.X(0.5), s.Y(0.5), eq)}
        {ln(s, [0, 0.26], [1.03, 0.26], COL.ink, w, { w: 4, cap: 'butt' })}
        {moved2 && ln(s, [0, pr], [1.03, pr], COL.indigo, 1, { w: 4, cap: 'butt' })}
        {gd(s, 0.26, 0.26, q * (moved2 ? 0.4 : 1), COL.slate, 'v')}{gd(s, 0.74, 0.26, q * (moved2 ? 0.4 : 1), COL.slate, 'v')}
        {moved2 && gd(s, lo, pr, 1, COL.slate, 'v')}{moved2 && gd(s, hi, pr, 1, COL.slate, 'v')}
        {pip(s.X(lo), s.Y(pr), q)}{pip(s.X(hi), s.Y(pr), q)}
        <g opacity={im}>{doubleArrow(PB + 62, s.X(lo), s.X(hi), COL.slate)}</g>
        <g opacity={dwl} stroke={COL.amber} strokeWidth={2.5}>
          <line x1={s.X(0.42)} y1={s.Y(0.155)} x2={s.X(0.35)} y2={s.Y(0.285)} /><line x1={s.X(0.58)} y1={s.Y(0.155)} x2={s.X(0.65)} y2={s.Y(0.285)} />
        </g>
      </g>}
      captions={[
        [0.6, 4.9, 'The domestic market', COL.body, 'These curves show only domestic buyers and domestic producers of one good.'],
        [5.0, 9.5, 'Without trade', COL.slate, 'With no trade, the domestic price would settle where the two curves cross.'],
        [9.6, 14.5, 'The world price', COL.ink, 'The world price is lower. Domestic firms supply Q₁, while buyers want Q₄.'],
        [14.6, 19.5, 'Imports', COL.slate, 'Imports fill the gap between Q₁ and Q₄.'],
        [19.6, 24.3, 'A tariff', COL.indigo, 'A tariff raises the price of imports, so the domestic price rises by the same amount.'],
        [24.4, 28.9, 'Imports shrink', COL.indigo, 'Domestic output rises to Q₂, purchases fall to Q₃, and imports shrink from both sides.'],
        [29.0, 33.7, 'Tariff revenue', COL.green, 'The government collects the tariff on every unit still imported.'],
        [33.8, 38.5, 'Deadweight loss', COL.amber, 'The two triangles are lost to everyone: costlier production and purchases never made.'],
        [38.6, 46, 'Who gains, who loses', COL.ink, 'Domestic producers and the government gain, but consumers lose more than both gain.'],
      ]}>
      {curveName(s.X(0.96) + 14, s.Y(0.96), 'S', COL.blue, prog(sp, 0.75, 1))}
      {curveName(s.X(0.96) + 14, s.Y(0.04) - 10, 'D', COL.red, prog(sp, 0.75, 1))}
      {tx(PL - 16, s.Y(0.26), supSym('P', 'w'), { align: 'right', o: w, color: COL.ink })}
      {tx(PL - 16, s.Y(0.38), supSym('P', 't'), { align: 'right', o: prog(t, 21, 21.8), color: COL.indigo })}
      {tx(PR + 24, s.Y(0.26) + 20, 'World price', { size: 21, align: 'right', o: w * prog(w, 0.8, 1), color: COL.ink })}
      {tx(PR + 24, s.Y(0.38) - 20, 'With tariff', { size: 21, align: 'right', o: prog(t, 21, 21.8), color: COL.indigo })}
      {tx(s.X(0.26), PB + 28, 'Q₁', { o: q, color: moved2 ? COL.faint : COL.slate })}{tx(s.X(0.74), PB + 28, 'Q₄', { o: q, color: moved2 ? COL.faint : COL.slate })}
      {tx(s.X(0.38), PB + 28, 'Q₂', { o: prog(t, 21, 21.8), color: COL.indigo })}{tx(s.X(0.62), PB + 28, 'Q₃', { o: prog(t, 21, 21.8), color: COL.indigo })}
      {tx(s.X(0.5), PB + 62, <span style={{ background: '#fff', padding: '0 10px' }}>Imports</span>, { size: 23, o: im })}
      {tx(s.X(0.5), s.Y(0.32), 'Revenue', { size: 25, o: rev, color: '#15803d' })}
      {tx(s.X(0.5), s.Y(0.12), 'Deadweight loss', { size: 23, o: dwl, color: COL.amber })}
    </Stage>
  );
}

// ── EXCHANGE RATES (Ch. 20) ──────────────────────────────────────────────────
function SceneExchange() {
  const t = useTime(), s = mainScale(1, 1);
  const sp = io(t, 4.7, 6.1), dp = io(t, 9.2, 10.6), e = fadeWin(t, 13.7), sh = io(t, 23.0, 25.6), a = 0.26 * sh;
  const x = 0.5 + a / 2, nw = prog(t, 25.2, 26.0), ar = fadeWin(t, 27.8), mvd = sh > 0;
  return (
    <Stage title="Exchange Rates · The Market for Dollars" xt="Quantity of dollars" yt="Euros per dollar" svg={
      <g>
        {ln(s, [0.06, 0.06], [0.96, 0.96], COL.blue, sp)}
        {ln(s, [0.04, 0.96], [0.96, 0.04], COL.red, dp, { o: 1 - 0.6 * sh, dash: sh > 0.05 ? '2 12' : undefined })}
        {mvd && ln(s, [0.04 + a, 0.96], [Math.min(1, 0.96 + a), 1 + a - Math.min(1, 0.96 + a)], COL.red)}
        {gd(s, 0.5, 0.5, e * (mvd ? 0.45 : 0))}{gd(s, x, x, e)}{dot(s.X(x), s.Y(x), e)}
        <g opacity={ar}>{vArrow(PL + 24, s.Y(0.5), s.Y(0.62), COL.green)}{hArrow(PB - 20, s.X(0.5), s.X(0.62), COL.green)}</g>
      </g>}
      captions={[
        [0.6, 4.6, 'A price like any other', COL.body, 'An exchange rate is a price. Here it is the price of one dollar, measured in euros.'],
        [4.7, 9.1, 'Supply of dollars', COL.blue, 'Americans supply dollars when they buy European goods, services, and assets.'],
        [9.2, 13.6, 'Demand for dollars', COL.red, 'Europeans demand dollars when they buy American goods, services, and assets.'],
        [13.7, 18.2, 'Equilibrium', COL.slate, 'In this example the market settles at 0.90 euros per dollar.'],
        [18.3, 22.9, 'A change', COL.amber, 'Now U.S. interest rates rise, so U.S. bonds and savings pay a better return.'],
        [23.0, 27.7, 'The shift', COL.red, 'Foreign savers want more dollars to buy those assets, so demand shifts right.'],
        [27.8, 32.5, 'Appreciation', COL.green, 'The dollar appreciates: each one now buys 1.00 euro instead of 0.90.'],
        [32.6, 37.3, 'Imports get cheaper', COL.blue, 'A 45 euro item used to cost an American $50. Now it costs $45.'],
        [37.4, 46, 'Exports get pricier', COL.amber, 'A $50 American item used to cost a European 45 euros. Now it costs 50.'],
      ]}>
      {curveName(s.X(0.96) + 14, s.Y(0.96), 'S', COL.blue, prog(sp, 0.75, 1))}
      {curveName(s.X(0.96) + 14, s.Y(0.04) - 10, mvd ? 'D₀' : 'D', COL.red, prog(dp, 0.75, 1) * (1 - 0.45 * sh))}
      {curveName(PR + 14, s.Y(0.26), 'D₁', COL.red, prog(t, 24.6, 25.6))}
      {tx(PL - 16, s.Y(0.5), '€0.90', { align: 'right', o: e, color: mvd ? COL.faint : COL.slate })}
      {tx(PL - 16, s.Y(0.63), '€1.00', { align: 'right', o: nw, color: COL.green })}
      {tx(s.X(0.5), PB + 30, 'Q₀*', { o: e, color: mvd ? COL.faint : COL.slate })}{tx(s.X(0.63), PB + 30, 'Q₁*', { o: nw, color: COL.green })}
    </Stage>
  );
}

// ── GAINS FROM TRADE (Ch. 19) ────────────────────────────────────────────────
// A: 30 wheat or 30 cloth (1W = 1C). B: 10 wheat or 20 cloth (1W = 2C). Trade at 1W = 1.5C;
// A ships 8 wheat for 12 cloth. Before: A (18,12), B (6,8). After: A (22,12), B (8,8).
function SceneGains() {
  const t = useTime();
  const A = scaleFor(215, 215, 400, 420, 36, 36), B = scaleFor(785, 215, 400, 420, 24, 24);
  const ax = io(t, 0.6, 1.8), pa = io(t, 2.4, 3.8), pb = io(t, 3.2, 4.6), nt = fadeWin(t, 15.4), sp = io(t, 20.2, 22.4);
  const tr = io(t, 25.2, 27.0), go = io(t, 30.2, 32.4), G = COL.green;
  const a = go > 0 ? [lerp(30, 22, go), lerp(0, 12, go)] : [lerp(18, 30, sp), lerp(12, 0, sp)];
  const b = go > 0 ? [lerp(0, 8, go), lerp(20, 8, go)] : [lerp(6, 0, sp), lerp(8, 20, sp)];
  const past = sp > 0 ? 0.45 : 0, after = fadeWin(t, 32.6);
  return (
    <Stage title="Comparative Advantage and the Gains from Trade" svg={
      <g>
        {panelAxes(A, ax)}{panelAxes(B, ax)}
        {ln(A, [0, 30], [30, 0], COL.blue, pa)}{ln(B, [0, 20], [10, 0], COL.blue, pb)}
        {ln(A, [30, 0], [7, 34.5], G, tr, { dash: '10 9', w: 4 })}{ln(B, [0, 20], [13.33, 0], G, tr, { dash: '10 9', w: 4 })}
        {gd(A, 18, 12, nt * (past || 1) * (1 - after))}{gd(B, 6, 8, nt * (past || 1) * (1 - after))}
        {gd(A, 22, 12, after)}{gd(B, 8, 8, after)}
        {pip(A.X(18), A.Y(12), past, COL.slate)}{pip(B.X(6), B.Y(8), past, COL.slate)}
        {pip(A.X(a[0]), A.Y(a[1]), nt, go > 0 ? G : COL.ink)}{pip(B.X(b[0]), B.Y(b[1]), nt, go > 0 ? G : COL.ink)}
      </g>}
      captions={[
        [0.6, 5.3, 'Two countries, two goods', COL.body, 'Each line shows what a country can produce on its own. Country A can make more of both.'],
        [5.4, 10.3, 'Cost of wheat in A', COL.blue, 'Country A can make 30 wheat or 30 cloth, so each wheat costs it 1 cloth.'],
        [10.4, 15.3, 'Cost of wheat in B', COL.blue, 'Country B can make 10 wheat or 20 cloth, so each wheat costs it 2 cloth.'],
        [15.4, 20.1, 'Without trade', COL.slate, 'On its own, A chooses 18 wheat and 12 cloth. B chooses 6 wheat and 8 cloth.'],
        [20.2, 25.1, 'Specialize', COL.ink, 'Wheat is cheaper to make in A, and cloth is cheaper in B. Each makes only that good.'],
        [25.2, 30.1, 'Terms of trade', G, 'They trade 1 wheat for 1.5 cloth, a rate between their two opportunity costs.'],
        [30.2, 35.1, 'Trade', G, 'A sends 8 wheat to B and gets 12 cloth in return.'],
        [35.2, 43, 'The gains', G, 'Both have as much cloth as before, plus more wheat: 4 extra for A and 2 extra for B.'],
      ]}>
      {[[A, 'Country A'], [B, 'Country B']].map(([s, h], k) => (
        <React.Fragment key={k}>
          {tx(s.L + s.W / 2, 128, h, { size: 27, o: ax, color: COL.ink })}
          {tx(s.L + 14, 184, 'Cloth', { size: 22, weight: 700, align: 'left', color: COL.body, o: ax })}
          {tx(s.R + 26, s.B + 66, 'Wheat', { size: 22, weight: 700, align: 'right', color: COL.body, o: ax })}
        </React.Fragment>))}
      {tx(A.L - 14, A.Y(30), '30', { align: 'right', o: pa, color: COL.blue })}{tx(A.X(30), A.B + 28, '30', { o: pa, color: COL.blue })}
      {tx(B.L - 14, B.Y(20), '20', { align: 'right', o: pb, color: COL.blue })}{tx(B.X(10), B.B + 28, '10', { o: pb, color: COL.blue })}
      {tx(A.X(18) - 2, A.B + 28, '18', { o: nt, color: past ? COL.faint : COL.slate })}{tx(A.L - 14, A.Y(12), '12', { align: 'right', o: nt })}
      {tx(B.X(6) - 4, B.B + 28, '6', { o: nt, color: past ? COL.faint : COL.slate })}{tx(B.L - 14, B.Y(8), '8', { align: 'right', o: nt })}
      {tx(A.X(22) + 2, A.B + 28, '22', { o: after, color: G })}{tx(B.X(8), B.B + 28, '8', { o: after, color: G })}
      {tx(A.X(22) + 20, A.Y(12) - 24, '+4 wheat', { o: fadeWin(t, 35.2), color: G, align: 'left', size: 24 })}
      {tx(B.X(8) + 20, B.Y(8) - 24, '+2 wheat', { o: fadeWin(t, 35.2), color: G, align: 'left', size: 24 })}
      {tx(A.X(13) + 18, A.Y(26), 'Trading line', { o: prog(tr, 0.7, 1), color: G, align: 'left', size: 22 })}
      {tx(B.X(4.5) + 16, B.Y(14), 'Trading line', { o: prog(tr, 0.7, 1), color: G, align: 'left', size: 22 })}
    </Stage>
  );
}

// ── INCREASING OPPORTUNITY COST (Ch. 1) ──────────────────────────────────────
function SceneOppCost() {
  const t = useTime(), s = mainScale(5.7, 16.6), f = (x) => 15 - (x * x + x) / 2;
  const c = io(t, 4.7, 6.6), at = [14.4, 17.4, 20.0, 22.2, 24.4], e0 = fadeWin(t, 9.4);
  const pos = at.reduce((v, a) => v + io(t, a, a + 1.2), 0);
  return (
    <Stage title="Increasing Opportunity Cost" xt="Food (tons)" yt="Phones (thousands)" svg={
      <g>
        {at.map((a, i) => { const o = prog(t, a + 0.9, a + 1.5); return (
          <g key={i} opacity={o}>
            <line x1={s.X(i)} y1={s.Y(f(i))} x2={s.X(i)} y2={s.Y(f(i + 1))} stroke={COL.amber} strokeWidth={7} strokeLinecap="round" />
            <line x1={s.X(i)} y1={s.Y(f(i + 1))} x2={s.X(i + 1)} y2={s.Y(f(i + 1))} stroke={COL.green} strokeWidth={4} strokeDasharray="6 8" />
          </g>); })}
        <Trace s={s} f={f} x0={0} x1={5} color={NAVY} p={c} w={6} />
        {[0, 1, 2, 3, 4, 5].map((i) => <g key={i}>{pip(s.X(i), s.Y(f(i)), i === 0 ? e0 : prog(t, at[i - 1] + 0.9, at[i - 1] + 1.4))}</g>)}
        {dot(s.X(pos), s.Y(f(pos)), e0)}
      </g>}
      captions={[
        [0.6, 4.6, 'Two goods', COL.body, 'Picture an economy that makes only food and phones.'],
        [4.7, 9.3, 'The frontier', NAVY, 'The curve shows the most it can make of each when all resources are fully used.'],
        [9.4, 14.3, 'All phones', COL.slate, 'Start with everything going to phones: 15 thousand phones and no food.'],
        [14.4, 17.3, 'The first ton', COL.amber, 'The first ton of food costs just 1 thousand phones.'],
        [17.4, 19.9, 'The second ton', COL.amber, 'The second ton costs 2 thousand.'],
        [20.0, 26.3, 'And so on', COL.amber, 'Each additional ton costs more phones than the one before it: 3, then 4, then 5 thousand.'],
        [26.4, 31.7, 'Why?', COL.ink, 'The first workers to switch are the best farmers. Later ones are much better at making phones.'],
        [31.8, 40, 'The law', COL.green, 'This is the law of increasing opportunity costs, and it is why the curve bows outward.'],
      ]}>
      {[0, 1, 2, 3, 4, 5].map((i) => <React.Fragment key={i}>{i > 0 && tx(s.X(i), PB + 30, String(i), { o: prog(t, 2, 2.8) })}</React.Fragment>)}
      {tx(PL - 18, s.Y(15), '15', { align: 'right', o: e0 })}
      {at.map((a, i) => <React.Fragment key={i}>{tx(s.X(i) + (i === 0 ? 16 : -16), (s.Y(f(i)) + s.Y(f(i + 1))) / 2 + (i === 0 ? 40 : 6), `−${i + 1}`,
        { align: i === 0 ? 'left' : 'right', color: COL.amber, size: 28, o: prog(t, a + 0.9, a + 1.5) })}</React.Fragment>)}
    </Stage>
  );
}

// ── NOMINAL VS. REAL GDP (Ch. 7) ─────────────────────────────────────────────
function SceneNominalReal() {
  const t = useTime(), s = mainScale(1, 0.92);
  const real = (x) => 0.34 + 0.26 * x, nom = (x) => real(x) * Math.pow(1.9, x - 0.5);
  const n = io(t, 4.7, 7.2), r = io(t, 9.4, 11.8), base = fadeWin(t, 14.2), l = fadeWin(t, 19.0), h = fadeWin(t, 23.8), xe = 0.93;
  const area = (x0, x1) => { const up = [], dn = []; for (let i = 0; i <= 30; i++) { const x = x0 + ((x1 - x0) * i) / 30; up.push([x, nom(x)]); dn.unshift([x, real(x)]); } return up.concat(dn); };
  return (
    <Stage title="Nominal vs. Real GDP" xt="Years" yt="GDP in dollars" svg={
      <g>
        {poly(s, area(0.03, 0.5), COL.indigo, 0.16 * l)}{poly(s, area(0.5, xe), COL.amber, 0.18 * h)}
        <Trace s={s} f={nom} x0={0.03} x1={xe} color={COL.red} p={n} /><Trace s={s} f={real} x0={0.03} x1={xe} color={COL.blue} p={r} />
        {gd(s, 0.5, real(0.5), base, COL.slate, 'v')}{dot(s.X(0.5), s.Y(real(0.5)), base)}
        <g opacity={h}>{doubleArrowV(s.X(xe) - 24, s.Y(nom(xe - 0.027)), s.Y(real(xe - 0.027)), COL.amber, 1)}</g>
      </g>}
      captions={[
        [0.6, 4.6, 'Measuring growth', COL.body, 'GDP is measured in dollars, so it rises when output grows or when prices rise.'],
        [4.7, 9.3, 'Nominal GDP', COL.red, 'Nominal GDP values each year’s output at that year’s prices. Here it climbs quickly.'],
        [9.4, 14.1, 'Real GDP', COL.blue, 'Real GDP values every year’s output at the same base-year prices. It grows more slowly.'],
        [14.2, 18.9, 'The base year', COL.slate, 'The two are equal in the base year, because the prices used are the same.'],
        [19.0, 23.7, 'Before the base year', COL.indigo, 'Prices were lower then, so nominal GDP sits below real GDP.'],
        [23.8, 28.5, 'After the base year', COL.amber, 'Prices have risen since, so nominal GDP is higher. The gap reflects inflation, not output.'],
        [28.6, 33.5, 'The price index', COL.ink, 'Divide nominal by real and multiply by 100 to get the GDP price index. The base year is 100.'],
        [33.6, 42, 'The takeaway', COL.blue, 'To see whether the economy actually produced more, follow real GDP.'],
      ]}>
      {curveName(s.X(xe) + 14, s.Y(nom(xe)), 'Nominal', COL.red, prog(n, 0.85, 1))}
      {curveName(s.X(xe) + 14, s.Y(real(xe)), 'Real', COL.blue, prog(r, 0.85, 1))}
      {tx(s.X(0.5), PB + 30, 'Base year', { o: base })}
      {tx(s.X(0.5), s.Y(real(0.5)) - 44, 'Index = 100', { o: fadeWin(t, 28.6), size: 24, color: COL.ink, align: 'right' })}
      {tx(s.X(0.8), s.Y(real(0.8)) + 42, 'Gap due to inflation', { o: h, color: COL.amber, size: 25 })}
    </Stage>
  );
}

// ── RULE OF 70 (Ch. 8) ───────────────────────────────────────────────────────
function SceneRule70() {
  const t = useTime(), s = mainScale(76, 880);
  const slow = (y) => 100 * Math.pow(2, y / 35), fast = (y) => 100 * Math.pow(2, y / 10);
  const p2 = io(t, 9.4, 13.6), p7 = io(t, 18.8, 23.0);
  const hit = (t0, t1, k) => prog(t, t0 + (t1 - t0) * k - 0.2, t0 + (t1 - t0) * k + 0.6);
  const S = [[35, 200, hit(9.4, 13.6, 0.55)], [70, 400, hit(9.4, 13.6, 0.95)]], F = [[10, 200, hit(18.8, 23, 0.35)], [20, 400, hit(18.8, 23, 0.6)], [30, 800, hit(18.8, 23, 0.95)]];
  return (
    <Stage title="The Rule of 70" xt="Years" yt="Real GDP per person (starts at 100)" svg={
      <g>
        {S.concat(F).map(([x, y, o], i) => <g key={i}>{gd(s, x, y, 0.55 * o, i < 2 ? COL.blue : COL.green)}</g>)}
        <Trace s={s} f={slow} x0={0} x1={73} color={COL.blue} p={p2} /><Trace s={s} f={fast} x0={0} x1={30.8} color={COL.green} p={p7} />
        {S.map(([x, y, o], i) => <g key={i}>{pip(s.X(x), s.Y(y), o, COL.blue)}</g>)}{F.map(([x, y, o], i) => <g key={i}>{pip(s.X(x), s.Y(y), o, COL.green)}</g>)}
        {pip(s.X(0), s.Y(100), fadeWin(t, 2.2))}
      </g>}
      captions={[
        [0.6, 4.6, 'Two countries', COL.body, 'Two countries start with the same income per person, but grow at different rates.'],
        [4.7, 9.3, 'The rule', COL.ink, 'To estimate how many years it takes to double, divide 70 by the annual growth rate.'],
        [9.4, 14.1, 'Growing 2% a year', COL.blue, '70 ÷ 2 = 35. Income doubles in about 35 years, and doubles again by year 70.'],
        [14.2, 18.7, 'A faster pace', COL.body, 'Now suppose the other country grows 7% a year.'],
        [18.8, 24.1, 'Growing 7% a year', COL.green, '70 ÷ 7 = 10. Income doubles about every 10 years: 200, then 400, then 800.'],
        [24.2, 29.5, 'The comparison', COL.slate, 'It reaches 400 in about 20 years. The slower country needs about 70.'],
        [29.6, 38, 'The takeaway', COL.ink, 'Growth compounds, so small differences in the rate become large differences in living standards.'],
      ]}>
      {[[100, fadeWin(t, 2.2)], [200, S[0][2]], [400, S[1][2]], [800, F[2][2]]].map(([v, o], i) => <React.Fragment key={i}>{tx(PL - 18, s.Y(v), String(v), { align: 'right', o })}</React.Fragment>)}
      {S.map(([x, , o], i) => <React.Fragment key={i}>{tx(s.X(x), PB + 30, String(x), { o, color: COL.blue })}</React.Fragment>)}
      {F.map(([x, , o], i) => <React.Fragment key={i}>{tx(s.X(x), PB + 30, String(x), { o, color: COL.green })}</React.Fragment>)}
      {curveName(s.X(54), s.Y(slow(54)) + 40, '2% growth', COL.blue, prog(p2, 0.85, 1))}
      {curveName(s.X(30.8) + 18, s.Y(840), '7% growth', COL.green, prog(p7, 0.9, 1))}
    </Stage>
  );
}

// ── BUSINESS CYCLE (Ch. 9) ───────────────────────────────────────────────────
function SceneCycle() {
  const t = useTime(), s = mainScale(1, 0.9), tr = (x) => 0.3 + 0.4 * x, f = (x) => tr(x) + 0.13 * Math.sin(3 * Math.PI * x);
  const X1 = 0.202, X2 = 0.4647, X3 = 0.8686;              // turning points of f
  const g = io(t, 4.7, 6.2);
  const seg = [[9.2, 11.0, 0.01, X1], [14.0, 16.2, X1, X2], [23.6, 26.4, X2, X3], [30.0, 31.2, X3, 0.99]];
  const x = seg.reduce((v, q) => v + (q[3] - q[2]) * io(t, q[0], q[1]), 0.01);
  const band = (a, b, c, o) => <rect x={s.X(a)} y={PT - 10} width={s.X(b) - s.X(a)} height={PB - PT + 10} fill={c} opacity={0.1 * o} />;
  const rec = fadeWin(t, 14.2), exp = fadeWin(t, 23.8), pk = prog(t, 11, 11.7), tg = prog(t, 18.9, 19.6), pk2 = prog(t, 26.4, 27.1);
  const pts = []; for (let i = 0; i <= 140; i++) { const v = 0.01 + ((x - 0.01) * i) / 140; pts.push(`${s.X(v).toFixed(1)} ${s.Y(f(v)).toFixed(1)}`); }
  return (
    <Stage title="The Business Cycle" xt="Time" yt="Real GDP" svg={
      <g>
        {band(X1, X2, COL.amber, rec)}{band(X2, X3, COL.green, exp)}
        {ln(s, [0.01, tr(0.01)], [0.99, tr(0.99)], COL.faint, g, { w: 4, dash: '10 10' })}
        <path d={'M' + pts.join('L')} fill="none" stroke={COL.blue} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" opacity={prog(t, 9.2, 9.5)} />
        {pip(s.X(X1), s.Y(f(X1)), pk)}{pip(s.X(X2), s.Y(f(X2)), tg)}{pip(s.X(X3), s.Y(f(X3)), pk2)}
      </g>}
      captions={[
        [0.6, 4.6, 'Output over time', COL.body, 'This graph follows an economy’s real GDP over many years.'],
        [4.7, 9.1, 'The growth trend', COL.body, 'Over the long run, output grows. The dashed line shows that trend.'],
        [9.2, 13.9, 'Peak', COL.slate, 'Actual output does not follow it smoothly. At a peak, activity is at its highest point.'],
        [14.0, 18.8, 'Recession', COL.amber, 'Then output falls. Firms cut production, and cyclical unemployment rises.'],
        [18.9, 23.5, 'Trough', COL.slate, 'The trough is the low point, where the decline ends.'],
        [23.6, 29.9, 'Expansion', COL.green, 'In an expansion, output and employment rise again, eventually passing the old peak.'],
        [30.0, 38, 'The cycle repeats', COL.blue, 'Real cycles are irregular. Each one differs in length and depth.'],
      ]}>
      {tx(s.X(X1), s.Y(f(X1)) - 36, 'Peak', { o: pk })}{tx(s.X(X2), s.Y(f(X2)) + 38, 'Trough', { o: tg })}{tx(s.X(X3), s.Y(f(X3)) - 36, 'Peak', { o: pk2 })}
      {tx(s.X((X1 + X2) / 2), PB - 26, 'Recession', { o: rec, color: COL.amber })}{tx(s.X((X2 + X3) / 2), PB - 26, 'Expansion', { o: exp, color: '#15803d' })}
      {tx(PR + 12, s.Y(tr(0.99)) + 36, 'Trend', { o: prog(g, 0.8, 1), color: COL.body, size: 24 })}
    </Stage>
  );
}

// ── CONSUMPTION SCHEDULE (Ch. 10) ────────────────────────────────────────────
// C = 75 + 0.75·DI, $ billions. Same px per dollar on both axes, so 45° is a true 45°.
function SceneConsumption() {
  const t = useTime(), s = scaleFor(PL, PT, PH, PH, 540, 540), f = (x) => 75 + 0.75 * x;
  const d = io(t, 4.7, 6.2), c = io(t, 9.4, 11.0), be = fadeWin(t, 14.2, 28.6), ga = fadeWin(t, 18.9, 23.5), st = fadeWin(t, 23.8, 33.4), up = io(t, 34.2, 36.2);
  const ro = fadeWin(t, 25.0, 33.4);
  return (
    <Stage title="The Consumption Schedule" xt="Disposable income ($ billions)" yt="Consumption ($ billions)" svg={
      <g>
        {poly(s, [[0, 0], [300, 300], [0, 75]], COL.amber, 0.22 * ga)}{poly(s, [[300, 300], [520, 520], [520, 465]], COL.green, 0.25 * ga)}
        {ln(s, [0, 0], [530, 530], COL.faint, d, { w: 4 })}
        {ln(s, [0, 75], [530, f(530)], COL.red, c, { o: 1 - 0.6 * up, dash: up > 0.05 ? '2 12' : undefined })}
        {up > 0 && ln(s, [0, 75 + 50 * up], [530, Math.min(540, f(530) + 50 * up)], COL.red)}
        {gd(s, 300, 300, be)}{dot(s.X(300), s.Y(300), be)}
        <g opacity={st} strokeWidth={5} strokeLinecap="round">
          <line x1={s.X(300)} y1={s.Y(300)} x2={s.X(400)} y2={s.Y(300)} stroke={COL.blue} /><line x1={s.X(400)} y1={s.Y(300)} x2={s.X(400)} y2={s.Y(375)} stroke={COL.amber} />
        </g>
        {pip(s.X(300), s.Y(300), st)}{pip(s.X(400), s.Y(375), st)}
      </g>}
      captions={[
        [0.6, 4.6, 'Income and spending', COL.body, 'How much do households spend at each level of disposable income?'],
        [4.7, 9.3, 'The 45° line', COL.body, 'Along this reference line, consumption equals income, so nothing is saved.'],
        [9.4, 14.1, 'The schedule', COL.red, 'Actual consumption rises with income, but by less than income does.'],
        [14.2, 18.8, 'Break-even', COL.slate, 'The lines cross at $300 billion, where households spend exactly what they earn.'],
        [18.9, 23.7, 'Saving and dissaving', COL.green, 'To the right, households save the gap. To the left, they spend more than they earn.'],
        [23.8, 28.9, 'One step up', COL.blue, 'Raise income by $100 billion, and consumption rises by $75 billion.'],
        [29.0, 34.1, 'The MPC', COL.amber, 'So the MPC, the slope of the line, is 0.75. The other 0.25 is saved, which is the MPS.'],
        [34.2, 42, 'Shifting the schedule', COL.red, 'A change in wealth, debt, or expectations shifts the line. Here, rising home values lift it.'],
      ]}>
      {curveName(s.X(530) + 14, s.Y(530), '45° line', COL.body, prog(d, 0.8, 1))}
      {curveName(s.X(530) + 14, s.Y(f(530)) + 8, up > 0 ? 'C₀' : 'C', COL.red, prog(c, 0.8, 1) * (1 - 0.45 * up))}
      {curveName(s.X(120), s.Y(f(120) + 50) - 26, 'C₁', COL.red, prog(t, 35.4, 36.2), 'right')}
      {tx(s.X(300), PB + 30, '300', { o: Math.max(be, st) })}{tx(PL - 18, s.Y(300), '300', { align: 'right', o: be })}
      {tx(s.X(400), PB + 30, '400', { o: st, color: COL.blue })}
      {tx(s.X(75), s.Y(205), 'Dissaving', { o: ga, color: COL.amber, size: 24 })}{tx(s.X(480), s.Y(330), 'Saving', { o: ga, color: '#15803d', size: 24 })}
      {tx(s.X(350), s.Y(300) + 24, '+100', { o: st, color: COL.blue, size: 24 })}{tx(s.X(400) + 14, s.Y(335), '+75', { o: st, color: COL.amber, size: 24, align: 'left' })}
      {tx(1040, s.Y(280), <span><span style={{ color: COL.amber }}>75</span> ÷ <span style={{ color: COL.blue }}>100</span> = 0.75</span>, { o: ro, size: 34 })}
      {tx(1040, s.Y(230), 'MPC', { o: ro, size: 26, color: COL.body })}
      {tx(1040, s.Y(150), '1 − 0.75 = 0.25', { o: fadeWin(t, 29.4, 33.4), size: 34 })}
      {tx(1040, s.Y(100), 'MPS', { o: fadeWin(t, 29.4, 33.4), size: 26, color: COL.body })}
    </Stage>
  );
}

// ── INVESTMENT DEMAND (Ch. 10) ───────────────────────────────────────────────
function SceneInvestment() {
  const t = useTime(), s = mainScale(58, 12.4), R = [10, 8, 6, 4, 2];
  const r = 7 - 4 * io(t, 19.0, 21.4), rl = io(t, 9.4, 10.8), idc = io(t, 24.2, 26.2), q = fadeWin(t, 14.2), low = t >= 19;
  return (
    <Stage title="Investment Demand" xt="Investment ($ billions)" yt="Expected return and real interest rate" svg={
      <g>
        {R.map((v, i) => { const g = io(t, 4.7 + i * 0.5, 5.7 + i * 0.5), on = v >= r && t >= 14.2;
          return <rect key={i} x={s.X(i * 10) + 5} y={s.Y(v * g)} width={s.X(10) - s.X(0) - 10} height={PB - s.Y(v * g)} rx={5}
            fill={on ? COL.green : COL.faint} opacity={(on ? 0.34 : 0.26) * (1 - 0.35 * idc)} />; })}
        {ln(s, [0, r], [57, r], COL.ink, rl, { w: 4, cap: 'butt' })}
        {ln(s, [2, 10.6], [54, 0.2], COL.indigo, idc)}
        {gd(s, 20, 7, idc)}{gd(s, 40, 3, idc)}{pip(s.X(20), s.Y(7), idc)}{pip(s.X(40), s.Y(3), idc)}
        <g opacity={q}>{low ? hArrow(PB + 62, s.X(20), s.X(40) - 2, COL.green) : null}</g>
      </g>}
      captions={[
        [0.6, 4.6, 'Should we invest?', COL.body, 'A business invests when the return it expects is higher than the cost of borrowing.'],
        [4.7, 9.3, 'Five projects', COL.slate, 'Line up five possible projects from highest return to lowest. Each costs $10 billion.'],
        [9.4, 14.1, 'The interest rate', COL.ink, 'Suppose the real interest rate is 7%. That is the cost of financing any of them.'],
        [14.2, 18.9, 'Worth doing', COL.green, 'Only two projects return more than 7%, so investment is $20 billion.'],
        [19.0, 24.1, 'The rate falls', COL.ink, 'At 3%, two more projects are worth doing. Investment rises to $40 billion.'],
        [24.2, 29.3, 'Investment demand', COL.indigo, 'Connect the choices at each rate, and you have the investment demand curve.'],
        [29.4, 38, 'Why it matters', COL.ink, 'This is how the Federal Reserve reaches the economy: lower rates bring more investment.'],
      ]}>
      {R.map((v, i) => <React.Fragment key={i}>{tx(s.X(i * 10 + 5), PB - 24, `${v}%`, { size: 24, o: prog(t, 5.6 + i * 0.5, 6.2 + i * 0.5), color: COL.slate })}</React.Fragment>)}
      {tx(PL - 18, s.Y(r), low && r > 3.02 ? '' : `${Math.round(r)}%`, { align: 'right', o: rl, color: COL.ink })}
      {tx(PL - 18, s.Y(7), '7%', { align: 'right', o: idc, color: COL.faint })}
      {tx(PR + 20, s.Y(r) - 22, 'Real interest rate', { size: 22, align: 'right', o: prog(rl, 0.8, 1), color: COL.ink })}
      {tx(s.X(20), PB + 30, '$20', { o: q, color: low ? COL.faint : COL.green })}{tx(s.X(40), PB + 30, '$40', { o: prog(t, 21, 21.8), color: COL.green })}
      {curveName(s.X(4) + 6, s.Y(10.6) - 14, 'Investment demand', COL.indigo, prog(idc, 0.8, 1))}
    </Stage>
  );
}

// ── MULTIPLIER ROUNDS (Ch. 10) ───────────────────────────────────────────────
function SceneMultiplier() {
  const t = useTime(), s = mainScale(10.6, 44), N = 10, cum = (n) => 40 * (1 - Math.pow(0.75, n));
  const at = [4.7, 9.4, 14.2, 18.8, 19.5, 20.2, 20.9, 21.6, 22.3, 23.0], lim = io(t, 24.6, 26.2);
  const money = ['$10', '$7.5', '$5.6', '$4.2'];
  return (
    <Stage title="The Multiplier, Round by Round" xt="Round of spending" yt="Total added to GDP ($ billions)" svg={
      <g>
        {at.map((a, i) => { const p = io(t, a, a + 0.9), lo = cum(i), hi = lo + (cum(i + 1) - lo) * p; return (
          <g key={i}>
            <rect x={s.X(i + 0.15)} y={s.Y(lo)} width={s.X(0.8) - s.X(0)} height={PB - s.Y(lo)} fill={COL.faint} opacity={0.22 * clamp(p * 6, 0, 1)} />
            <rect x={s.X(i + 0.15)} y={s.Y(hi)} width={s.X(0.8) - s.X(0)} height={s.Y(lo) - s.Y(hi)} fill={i === 0 ? COL.indigo : COL.blue} opacity={0.85} rx={3} />
          </g>); })}
        {ln(s, [0, 40], [10.5, 40], COL.green, lim, { w: 4, dash: '10 9' })}
      </g>}
      captions={[
        [0.6, 4.6, 'One new project', COL.body, 'A firm spends $10 billion on a new plant. How much does GDP rise in the end?'],
        [4.7, 9.3, 'Round 1', COL.indigo, 'The $10 billion becomes income for the workers and suppliers who build it.'],
        [9.4, 14.1, 'Round 2', COL.blue, 'With an MPC of 0.75, they spend $7.5 billion of it, which becomes income for others.'],
        [14.2, 18.7, 'Round 3', COL.blue, 'Those people spend 75% again: about $5.6 billion more.'],
        [18.8, 24.5, 'And so on', COL.blue, 'Every round is smaller than the last, because part of each dollar is saved.'],
        [24.6, 29.9, 'The total', COL.green, 'The rounds add up to $40 billion, four times the original spending.'],
        [30.0, 34.9, 'The formula', COL.ink, 'Multiplier = 1 ÷ (1 − MPC) = 1 ÷ 0.25 = 4.'],
        [35.0, 43, 'It works both ways', COL.amber, 'A $10 billion drop in spending would shrink GDP by up to $40 billion.'],
      ]}>
      {at.map((a, i) => <React.Fragment key={i}>{tx(s.X(i + 0.55), PB + 30, String(i + 1), { o: prog(t, a, a + 0.6), size: 24 })}</React.Fragment>)}
      {money.map((m, i) => <React.Fragment key={i}>{tx(s.X(i + 0.55), s.Y(cum(i + 1)) - 22, '+' + m, { o: prog(t, at[i] + 0.7, at[i] + 1.2), size: 24, color: i === 0 ? COL.indigo : COL.blue })}</React.Fragment>)}
      {tx(PL - 18, s.Y(10), '10', { align: 'right', o: prog(t, 5.2, 5.8) })}{tx(PL - 18, s.Y(40), '40', { align: 'right', o: lim, color: COL.green })}
      {tx(s.X(0.3), s.Y(40) - 24, 'Total: $10 billion × 4', { align: 'left', o: prog(lim, 0.7, 1), color: '#15803d', size: 25 })}
    </Stage>
  );
}

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  MICRO SERIES                                                              ║
// ╚══════════════════════════════════════════════════════════════════════════╝
// Captions sit on a steady 4.8 s beat: beat k starts at bt(k). caps() turns
// [kicker, color, text] rows into timed captions; the last one runs to `end`.
const bt = (k) => 0.6 + 4.8 * k;
const caps = (end, rows) => rows.map(([k, c, x], i) => [bt(i), i === rows.length - 1 ? end : bt(i + 1) - 0.1, k, c, x]);
const inn = (t, k, d = 0) => io(t, bt(k) + d, bt(k) + d + 1.6);          // curve draw-in or move at beat k
const show = (t, k, d = 0, out) => fadeWin(t, bt(k) + d, out);          // fade in at beat k
const DKG = '#15803d';
// Shaded area between f and g from x0 to x1.
const between = (s, f, g, x0, x1, fill, o) => {
  const up = [], dn = [];
  for (let i = 0; i <= 40; i++) { const x = x0 + ((x1 - x0) * i) / 40; up.push([x, f(x)]); dn.unshift([x, g(x)]); }
  return poly(s, up.concat(dn), fill, o);
};
const rectOn = (s, x0, y0, x1, y1, fill, o) => poly(s, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill, o);

// One firm's cost curves, shared by every market-structure scene so they compare directly.
// AVC bottoms out at q = 6 (6.8) and ATC at q = 8 (14). MC passes through both minimums.
const FCOST = 51.2;
const cAVC = (q) => 14 - 2.4 * q + 0.2 * q * q;
const cMC = (q) => 14 - 4.8 * q + 0.6 * q * q;
const cATC = (q) => cAVC(q) + FCOST / q;
const qForMC = (p) => (4.8 + Math.sqrt(Math.max(0, 23.04 - 2.4 * (14 - p)))) / 1.2;   // rising part of MC

// ── CIRCULAR FLOW ────────────────────────────────────────────────────────────
function SceneCircular() {
  const t = useTime();
  const at = (pts, u) => { const L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), sum = L.reduce((a, b) => a + b, 0);
    let d = clamp(u, 0, 1) * sum; for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) { const k = d / L[i]; return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)]; } d -= L[i]; } };
  const flow = (pts, color, beat, d, dir) => {
    const p = inn(t, beat, d), e = pts[pts.length - 1], b = pts[pts.length - 2], v = Math.abs(e[0] - b[0]) < 1;
    const sg = v ? Math.sign(e[1] - b[1]) : Math.sign(e[0] - b[0]), c = at(pts, ((t * 0.28 + dir) % 1));
    const head = v ? `${e[0] - 10},${e[1] - sg * 16} ${e[0]},${e[1]} ${e[0] + 10},${e[1] - sg * 16}` : `${e[0] - sg * 16},${e[1] - 10} ${e[0]},${e[1]} ${e[0] - sg * 16},${e[1] + 10}`;
    return (<g>
      <path d={'M' + pts.map((q) => q.join(' ')).join('L')} fill="none" stroke={color} strokeWidth={5} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} opacity={clamp(p * 8, 0, 1)} />
      <polygon points={head} fill={color} opacity={prog(p, 0.9, 1)} />
      {p >= 1 && <circle cx={c[0]} cy={c[1]} r={9} fill={color} stroke="#fff" strokeWidth={3} />}
    </g>);
  };
  const box = (x, y, a, b, k, color, w = 270) => { const o = show(t, k); return (
    <g opacity={o}><rect x={x - w / 2} y={y - 48} width={w} height={96} rx={16} fill="#fff" stroke={color} strokeWidth={4} />
      <text x={x} y={y - 4} textAnchor="middle" fontFamily={GROT} fontSize={28} fontWeight={700} fill={COL.ink}>{a}</text>
      <text x={x} y={y + 27} textAnchor="middle" fontFamily={SANS} fontSize={20} fontWeight={600} fill={COL.body}>{b}</text></g>); };
  const R = COL.indigo, M = COL.green, r = inn(t, 2, 1), g = inn(t, 3, 1);
  const rl = (x, y, s, al, k, d, c) => tx(x, y, s, { size: 22, color: c, align: al, o: show(t, k, d) });
  return (
    <Stage title="The Circular Flow Model" svg={
      <g>
        {flow([[1190, 392], [1190, 152], [837, 152]], R, 2, 0.2, 0)}{flow([[563, 152], [210, 152], [210, 390]], R, 2, 1.0, 0.25)}
        {flow([[210, 488], [210, 728], [561, 728]], R, 3, 0.2, 0.5)}{flow([[837, 728], [1190, 728], [1190, 490]], R, 3, 1.0, 0.75)}
        {flow([[1090, 488], [1090, 680], [839, 680]], M, 4, 0.2, 0)}{flow([[563, 680], [310, 680], [310, 490]], M, 4, 1.0, 0.25)}
        {flow([[310, 392], [310, 200], [561, 200]], M, 5, 0.2, 0.5)}{flow([[837, 200], [1090, 200], [1090, 390]], M, 5, 1.0, 0.75)}
        {box(260, 440, 'Businesses', 'make goods', 0, COL.blue, 220)}{box(1140, 440, 'Households', 'own resources', 0, COL.red, 220)}
        {box(700, 176, 'Resource markets', 'labor, land, capital', 1, COL.axis)}{box(700, 704, 'Product markets', 'goods and services', 1, COL.axis)}
      </g>}
      captions={caps(41, [
        ['Two groups', COL.body, 'A market economy has two main groups of decision-makers: households and businesses.'],
        ['Two markets', COL.slate, 'They meet in two kinds of markets: one for resources and one for finished products.'],
        ['Resources', R, 'Households supply labor, land, capital, and entrepreneurship. Businesses put them to work.'],
        ['Products', R, 'Businesses turn those resources into goods and services, which go back to households.'],
        ['Spending', M, 'Money moves the other way. Household spending becomes revenue for businesses.'],
        ['Income', M, 'Businesses pay for the resources they use, and those payments are household income.'],
        ['The big idea', COL.ink, 'The two flows never stop, because one person’s spending is always another person’s income.'],
      ])}>
      {rl(1010, 126, 'Resources', 'center', 2, 0.8, R)}{rl(390, 126, 'Resources', 'center', 2, 1.6, R)}
      {rl(385, 754, 'Goods and services', 'center', 3, 0.8, R)}{rl(1015, 754, 'Goods and services', 'center', 3, 1.6, R)}
      {rl(965, 654, 'Spending', 'center', 4, 0.8, DKG)}{rl(436, 654, 'Revenue', 'center', 4, 1.6, DKG)}
      {rl(436, 228, 'Costs', 'center', 5, 0.8, DKG)}{rl(965, 228, 'Income', 'center', 5, 1.6, DKG)}
    </Stage>
  );
}

// ── CONSUMER AND PRODUCER SURPLUS ────────────────────────────────────────────
function SceneSurplus() {
  const t = useTime(), s = mainScale(1, 1), c = inn(t, 0, 0.8), e = show(t, 1), cs = show(t, 2), ps = show(t, 3), cut = inn(t, 5), dw = show(t, 6), q = 0.5 - 0.2 * cut;
  return (
    <Stage title="Consumer and Producer Surplus" xt="Quantity" yt="Price" svg={
      <g>
        {between(s, (x) => 1 - x, () => 0.5, 0, q, COL.red, 0.2 * cs)}{between(s, () => 0.5, (x) => x, 0, q, COL.blue, 0.2 * ps)}
        {poly(s, [[0.3, 0.3], [0.3, 0.7], [0.5, 0.5]], COL.amber, 0.45 * dw)}
        {ln(s, [0.01, 0.01], [0.96, 0.96], COL.blue, c)}{ln(s, [0.01, 0.99], [0.96, 0.04], COL.red, c)}
        {gd(s, 0.5, 0.5, e)}{dot(s.X(0.5), s.Y(0.5), e)}
        {cut > 0 && ln(s, [q, 0], [q, 1 - q], COL.ink, 1, { w: 4 })}
      </g>}
      captions={caps(43, [
        ['The market', COL.body, 'Demand shows what buyers are willing to pay. Supply shows what it costs sellers to produce.'],
        ['One price', COL.slate, 'In equilibrium, everyone trades at the same price, P*.'],
        ['Consumer surplus', COL.red, 'Many buyers would have paid more than P*. The difference is their gain.'],
        ['Producer surplus', COL.blue, 'Many sellers would have accepted less than P*. That difference is their gain.'],
        ['Efficiency', COL.ink, 'At equilibrium, the two areas together are as large as they can be.'],
        ['Too few trades', COL.amber, 'Now suppose something holds the quantity below Q*, such as a limit on sales.'],
        ['Deadweight loss', COL.amber, 'The trades in this triangle never happen, even though buyers valued them above their cost.'],
        ['The takeaway', COL.ink, 'Deadweight loss is value that nobody gets. It is how economists measure inefficiency.'],
      ])}>
      {curveName(s.X(0.96) + 14, s.Y(0.96), 'S', COL.blue, prog(c, 0.8, 1))}{curveName(s.X(0.96) + 14, s.Y(0.04) - 10, 'D', COL.red, prog(c, 0.8, 1))}
      {tx(PL - 16, s.Y(0.5), 'P*', { align: 'right', o: e })}{tx(s.X(0.5), PB + 30, 'Q*', { o: e })}
      {tx(s.X(0.135), s.Y(0.62), 'Consumer surplus', { o: cs, color: COL.red, size: 24 })}{tx(s.X(0.135), s.Y(0.38), 'Producer surplus', { o: ps, color: COL.blue, size: 24 })}
      {tx(s.X(0.3), PB + 30, 'Limit', { o: prog(cut, 0.7, 1), color: COL.ink })}
      {tx(s.X(0.56), s.Y(0.5), 'Deadweight loss', { o: dw, color: COL.amber, size: 25, align: 'left' })}
    </Stage>
  );
}

// ── EXTERNALITIES ────────────────────────────────────────────────────────────
function SceneExternality({ neg }) {
  const t = useTime(), s = mainScale(1, 1), c = inn(t, 0, 0.8), e = show(t, 1), so = inn(t, 2), ef = show(t, 3), dw = show(t, 4), fix = inn(t, 5), nw = show(t, 6), W = 0.26;
  const X = neg ? 0.37 : 0.63, G = COL.green;
  const sup = (k) => [[Math.max(0.03, 0), Math.max(0.03, 0) + k], [Math.min(0.96, 1 - k), Math.min(0.96, 1 - k) + k]];
  const dem = (k) => [[Math.max(0.03, k), 1 + k - Math.max(0.03, k)], [Math.min(1, 0.96 + k), 1 + k - Math.min(1, 0.96 + k)]];
  const S0 = sup(0), S1 = sup(W), D0 = dem(0), D1 = dem(W), mk = neg ? sup(W * fix) : dem(W * fix);
  const curX = 0.5 + (X - 0.5) * fix, curY = 0.5 + 0.13 * fix;
  const text = neg ? [
    ['A market with pollution', COL.body, 'Demand shows the benefit to buyers. Supply shows only the costs the firm itself pays.'],
    ['The market outcome', COL.slate, 'Left alone, the market produces Qₘ.'],
    ['The full cost', COL.indigo, 'Production also harms people nearby. Adding that harm gives the marginal social cost, MSC.'],
    ['The efficient quantity', G, 'Counting every cost, the best quantity is smaller, at Qₑ.'],
    ['Overproduction', COL.amber, 'Each unit past Qₑ costs society more than it is worth. The triangle is the deadweight loss.'],
    ['A tax', COL.ink, 'A tax equal to the harm makes the firm face the full cost, so supply shifts up to MSC.'],
    ['The result', G, 'Output falls to the efficient level, and the price now reflects the true cost.'],
    ['Keep in mind', COL.slate, 'The efficient amount of pollution is usually not zero. It is where added benefit equals added cost.'],
  ] : [
    ['A market with spillover benefits', COL.body, 'Think of vaccines. Demand shows only the benefit to the person who gets one.'],
    ['The market outcome', COL.slate, 'Left alone, the market provides Qₘ.'],
    ['The full benefit', COL.indigo, 'Each one also protects other people. Adding that gives the marginal social benefit, MSB.'],
    ['The efficient quantity', G, 'Counting every benefit, the best quantity is larger, at Qₑ.'],
    ['Underproduction', COL.amber, 'Units between Qₘ and Qₑ are worth more than they cost, but the market never provides them.'],
    ['A subsidy', COL.ink, 'A subsidy to buyers equal to the outside benefit shifts demand up to MSB.'],
    ['The result', G, 'The quantity rises to the efficient level.'],
    ['The takeaway', COL.slate, 'Spillover costs lead to too much of a good. Spillover benefits lead to too little.'],
  ];
  return (
    <Stage title={neg ? 'A Negative Externality' : 'A Positive Externality'} xt="Quantity" yt="Price" svg={
      <g>
        {neg ? poly(s, [[0.37, 0.63], [0.5, 0.5], [0.5, 0.76]], COL.amber, 0.45 * dw * (1 - fix)) : poly(s, [[0.63, 0.63], [0.5, 0.5], [0.5, 0.76]], COL.amber, 0.45 * dw * (1 - fix))}
        {ln(s, S0[0], S0[1], COL.blue, c, { o: neg ? 1 - 0.55 * fix : 1 })}{ln(s, D0[0], D0[1], COL.red, c, { o: neg ? 1 : 1 - 0.55 * fix })}
        {neg ? ln(s, S1[0], S1[1], COL.indigo, so, { dash: '10 9' }) : ln(s, D1[0], D1[1], COL.indigo, so, { dash: '10 9' })}
        {fix > 0 && ln(s, mk[0], mk[1], neg ? COL.blue : COL.red)}
        {gd(s, 0.5, 0.5, e * (1 - 0.55 * ef))}{gd(s, X, 0.63, ef * (fix > 0 ? 0.5 : 1), G)}
        {fix > 0 && gd(s, curX, curY, 1)}{pip(s.X(X), s.Y(0.63), ef * (1 - fix), G)}{dot(s.X(curX), s.Y(curY), e)}
        <g opacity={show(t, 5, 0.8)}>{vArrow(s.X(neg ? 0.2 : 0.8), s.Y(neg ? 0.2 : 0.2) - 6, s.Y(neg ? 0.46 : 0.46) + 8, COL.ink)}</g>
        <g opacity={nw}>{hArrow(PB - 20, s.X(0.5), s.X(X) + (neg ? 6 : -6), G)}</g>
      </g>}
      captions={caps(43, text)}>
      {curveName(s.X(0.96) + 14, s.Y(0.96), neg ? 'S' : 'S', COL.blue, prog(c, 0.8, 1) * (neg ? 1 - 0.45 * fix : 1))}
      {curveName(s.X(0.96) + 14, s.Y(0.04) - 10, 'D', COL.red, prog(c, 0.8, 1) * (neg ? 1 : 1 - 0.45 * fix))}
      {neg ? curveName(s.X(0.74) - 6, s.Y(1) - 22, 'MSC', COL.indigo, prog(so, 0.8, 1), 'center') : curveName(PR + 14, s.Y(0.26), 'MSB', COL.indigo, prog(so, 0.8, 1))}
      {tx(s.X(0.5), PB + 30, subSym('Q', 'm'), { o: e, color: ef > 0.5 ? COL.faint : COL.slate })}{tx(s.X(X), PB + 30, subSym('Q', 'e'), { o: ef, color: G })}
      {tx(PL - 16, s.Y(0.5), subSym('P', 'm'), { align: 'right', o: e, color: ef > 0.5 ? COL.faint : COL.slate })}{tx(PL - 16, s.Y(0.63), subSym('P', 'e'), { align: 'right', o: ef, color: G })}
      {neg ? tx(s.X(0.515), s.Y(0.725), 'Deadweight loss', { align: 'left', o: dw * (1 - fix), color: COL.amber, size: 24 }) : tx(s.X(0.485), s.Y(0.725), 'Deadweight loss', { align: 'right', o: dw * (1 - fix), color: COL.amber, size: 24 })}
      {neg ? tx(s.X(0.2) - 14, s.Y(0.33) - 6, 'Tax', { align: 'right', o: show(t, 5, 0.8), color: COL.ink, size: 25 }) : tx(s.X(0.8) - 14, s.Y(0.13), 'Subsidy', { align: 'right', o: show(t, 5, 0.8), color: COL.ink, size: 25 })}
    </Stage>
  );
}
const SceneNegExt = () => SceneExternality({ neg: true });
const ScenePosExt = () => SceneExternality({ neg: false });

// ── ELASTICITY AND TOTAL REVENUE ─────────────────────────────────────────────
// P = 10 - Q, so revenue = P(10 - P): 9 at $9, 25 at $5, 9 at $1.
function SceneElasticRevenue() {
  const t = useTime(), A = scaleFor(215, 215, 400, 420, 10.6, 10.6), B = scaleFor(785, 215, 400, 420, 10.6, 28);
  const ax = io(t, 0.6, 1.8), d = inn(t, 0, 1.2), r = show(t, 1), m1 = io(t, bt(2), bt(2) + 3.6), m2 = io(t, bt(4), bt(4) + 3.6), p = 9 - 4 * m1 - 4 * m2, q = 10 - p;
  const f = (x) => x * (10 - x), hx = Math.max(1, q);
  return (
    <Stage title="Elasticity and Total Revenue" svg={
      <g>
        {panelAxes(A, ax)}{panelAxes(B, ax)}
        {rectOn(A, 0, 0, q, p, COL.green, 0.2 * r)}
        {ln(A, [0, 10], [5, 5], COL.indigo, clamp(d * 2, 0, 1))}{ln(A, [5, 5], [10, 0], COL.amber, clamp(d * 2 - 1, 0, 1))}
        {gd(A, q, p, r)}{pip(A.X(q), A.Y(p), r)}
        <Trace s={B} f={f} x0={0} x1={10} color={COL.faint} p={show(t, 6)} w={3} />
        {t >= bt(1) && <Trace s={B} f={f} x0={1} x1={hx + 0.001} color={COL.green} />}{gd(B, q, f(q), r)}{pip(B.X(q), B.Y(f(q)), r)}
      </g>}
      captions={caps(43, [
        ['Demand', COL.body, 'Here is a demand curve. At $9, buyers want 1 unit. At $1, they want 9.'],
        ['Total revenue', COL.green, 'Total revenue is price times quantity, the shaded rectangle. At $9 it is just $9.'],
        ['Cut the price', COL.indigo, 'Lower the price toward $5. The gain in quantity outweighs the lower price, so revenue rises.'],
        ['Elastic', COL.indigo, 'On the upper half, demand is elastic: price and revenue move in opposite directions.'],
        ['Keep cutting', COL.amber, 'Below $5, each price cut brings in too few extra sales, so revenue falls.'],
        ['Inelastic', COL.amber, 'On the lower half, demand is inelastic: price and revenue move in the same direction.'],
        ['The peak', COL.green, 'Revenue peaks at $25, in the middle, where demand is unit elastic.'],
        ['The takeaway', COL.ink, 'Slope is not elasticity. This line has one slope, but its elasticity changes at every point.'],
      ])}>
      {[[A, 'Demand', 'Price', 'Quantity'], [B, 'Total revenue', 'Revenue', 'Quantity']].map(([s, h, y, x], k) => (
        <React.Fragment key={k}>{tx(s.L + s.W / 2, 128, h, { size: 26, o: ax, color: COL.ink })}{tx(s.L + 14, 178, y, { size: 21, weight: 700, align: 'left', color: COL.body, o: ax })}
          {tx(s.R + 26, s.B + 66, x, { size: 21, weight: 700, align: 'right', color: COL.body, o: ax })}</React.Fragment>))}
      {tx(A.L - 14, A.Y(p), '$' + Math.round(p), { align: 'right', o: r })}{tx(A.X(q), A.B + 28, String(Math.round(q)), { o: r })}{tx(B.X(q), B.B + 28, String(Math.round(q)), { o: r })}
      {tx(B.L - 14, B.Y(f(q)), '$' + Math.round(f(q)), { align: 'right', o: r, color: COL.green })}
      {tx(A.X(2.5) + 22, A.Y(7.5) - 18, 'Elastic', { align: 'left', o: show(t, 3), color: COL.indigo, size: 25 })}{tx(A.X(7.5) + 16, A.Y(2.5) - 22, 'Inelastic', { align: 'left', o: show(t, 5), color: COL.amber, size: 25 })}
      {tx(A.X(5) + 18, A.Y(5) - 20, 'Unit elastic', { align: 'left', o: show(t, 6), color: DKG, size: 24 })}{tx(B.X(5), B.Y(25) - 28, 'Peak: $25', { o: show(t, 6), color: DKG, size: 25 })}
    </Stage>
  );
}

// ── SUPPLY ELASTICITY OVER TIME ──────────────────────────────────────────────
function SceneSupplyTime() {
  const t = useTime(), s = mainScale(1, 1), d = inn(t, 0, 0.8), e = show(t, 1), v = inn(t, 1), sh = inn(t, 2), a = inn(t, 3), sr = inn(t, 4), lr = inn(t, 5), k = 0.26;
  const pts = [[0.5, 0.76, show(t, 3, 0.8), COL.amber, 'P₁'], [0.63, 0.63, show(t, 4, 1.4), COL.indigo, 'P₂'], [0.7, 0.56, show(t, 5, 1.4), COL.green, 'P₃']];
  return (
    <Stage title="Supply Becomes More Elastic over Time" xt="Quantity" yt="Price" svg={
      <g>
        {ln(s, [0.03, 0.97], [0.96, 0.04], COL.red, d, { o: 1 - 0.6 * sh, dash: sh > 0.05 ? '2 12' : undefined })}
        {sh > 0 && ln(s, [Math.max(0.03, k * sh + 0.03), Math.min(0.97, 1 + k * sh - 0.03)], [Math.min(1, 0.96 + k * sh), 1 + k * sh - Math.min(1, 0.96 + k * sh)], COL.red)}
        {ln(s, [0.5, 0], [0.5, 0.95], COL.amber, v)}{ln(s, [0.08, 0.08], [0.92, 0.92], COL.indigo, sr)}{ln(s, [0.05, 0.365], [0.97, 0.641], COL.green, lr)}
        {gd(s, 0.5, 0.5, e)}{dot(s.X(0.5), s.Y(0.5), e)}
        {pts.map(([x, y, o, c], i) => <g key={i}>{gd(s, x, y, o, c)}{pip(s.X(x), s.Y(y), o, c)}</g>)}
      </g>}
      captions={caps(38, [
        ['Demand', COL.body, 'Picture the market for fresh tomatoes at a farmers’ market.'],
        ['Right now', COL.amber, 'This morning, the harvest is already picked. The quantity cannot change, so supply is vertical.'],
        ['Demand jumps', COL.red, 'Suddenly, more people want tomatoes, and demand shifts right.'],
        ['Market period', COL.amber, 'Sellers cannot bring more today, so the whole adjustment is in price, which jumps to P₁.'],
        ['Short run', COL.indigo, 'Over the next few months, growers add labor and fertilizer. Quantity rises and price eases to P₂.'],
        ['Long run', COL.green, 'In time, growers plant more land and new growers enter. Quantity rises again and price falls to P₃.'],
        ['The takeaway', COL.ink, 'The more time producers have, the more elastic supply is, and the less the price has to move.'],
      ])}>
      {curveName(s.X(0.96) + 14, s.Y(0.04) - 10, sh > 0 ? 'D₀' : 'D', COL.red, prog(d, 0.8, 1) * (1 - 0.45 * sh))}{curveName(PR + 14, s.Y(0.26), 'D₁', COL.red, prog(sh, 0.8, 1))}
      {tx(s.X(0.5), s.Y(0.95) - 22, 'Market period', { o: prog(v, 0.8, 1), color: COL.amber, size: 24 })}{tx(s.X(0.92) + 10, s.Y(0.92) - 14, 'Short run', { o: prog(sr, 0.8, 1), color: COL.indigo, size: 24, align: 'left' })}
      {tx(s.X(0.97) + 12, s.Y(0.641) - 8, 'Long run', { o: prog(lr, 0.8, 1), color: DKG, size: 24, align: 'left' })}
      {tx(PL - 16, s.Y(0.5) + 6, 'P₀', { align: 'right', o: e })}{tx(s.X(0.5), PB + 30, 'Q₀', { o: e })}
      {pts.map(([x, y, o, c, l], i) => <React.Fragment key={i}>{tx(PL - 16, s.Y(y), l, { align: 'right', o, color: c })}{i > 0 && tx(s.X(x), PB + 30, i === 1 ? 'Q₂' : 'Q₃', { o, color: c })}</React.Fragment>)}
    </Stage>
  );
}

// ── TOTAL AND MARGINAL (utility and production share this) ───────────────────
function TotalMarginal({ title, marg, ymT, ymM, x, hA, hB, captions, turn, note, start = 1 }) {
  const t = useTime(), n = marg.length, A = scaleFor(215, 215, 400, 420, n + 0.4, ymT), B = scaleFor(785, 215, 400, 420, n + 0.4, ymM), ax = io(t, 0.6, 1.8);
  const cum = marg.reduce((v, m) => v.concat(v[v.length - 1] + m), [0]);
  const at = (i) => (i < 1 ? bt(start) + 0.2 : i < 2 ? bt(start + 1) + 0.2 : bt(start + 2) + 0.2 + (i - 2) * 1.15);
  return (
    <Stage title={title} captions={captions} svg={
      <g>
        {panelAxes(A, ax)}{panelAxes(B, ax)}
        {marg.map((m, i) => { const p = io(t, at(i), at(i) + 0.9); return (
          <g key={i}>
            {ln(A, [i, cum[i]], [i + 1, cum[i + 1]], COL.blue, p)}{pip(A.X(i + 1), A.Y(cum[i + 1]), prog(p, 0.9, 1), COL.blue)}
            <rect x={A.X(i + 1) - 2.5} y={A.Y(cum[i + 1])} width={5} height={Math.max(0, A.Y(cum[i]) - A.Y(cum[i + 1]))} fill={i >= turn ? COL.amber : COL.green} opacity={0.75 * prog(p, 0.9, 1)} />
            <rect x={B.X(i + 0.62)} y={B.Y(m * p)} width={B.X(0.76) - B.X(0)} height={B.B - B.Y(m * p)} rx={4} fill={i >= turn ? COL.amber : COL.green} opacity={0.8} />
          </g>); })}
      </g>}>
      {[[A, hA], [B, hB]].map(([s, h], k) => (
        <React.Fragment key={k}>{tx(s.L + s.W / 2, 134, h, { size: 26, o: ax, color: COL.ink })}{tx(s.R + 26, s.B + 66, x, { size: 21, weight: 700, align: 'right', color: COL.body, o: ax })}
          {marg.map((m, i) => <React.Fragment key={i}>{tx(s.X(i + 1), s.B + 28, String(i + 1), { size: 23, o: prog(t, at(i), at(i) + 0.5) })}</React.Fragment>)}</React.Fragment>))}
      {marg.map((m, i) => <React.Fragment key={i}>
        {tx(B.X(i + 1), B.Y(Math.max(m, 0)) - 20, '+' + m, { size: 23, o: prog(t, at(i) + 0.7, at(i) + 1.1), color: i >= turn ? COL.amber : DKG })}
        {tx(A.X(i + 1) - 10, A.Y(cum[i + 1]) - 26, String(cum[i + 1]), { size: 22, align: 'center', o: prog(t, at(i) + 0.7, at(i) + 1.1), color: COL.blue })}</React.Fragment>)}
      {note && tx(B.X(note[0]), B.Y(note[1]), note[2], { size: 23, color: COL.amber, o: show(t, note[3]) })}
    </Stage>
  );
}
const SceneUtility = () => TotalMarginal({
  title: 'Diminishing Marginal Utility', marg: [10, 8, 6, 3, 1, 0], ymT: 33, ymM: 12.5, x: 'Slices of pizza', hA: 'Total utility', hB: 'Marginal utility', turn: 1,
  captions: caps(38, [
    ['Pizza night', COL.body, 'Utility is satisfaction. Suppose we could count it in points, slice by slice.'],
    ['The first slice', COL.green, 'You are hungry, and the first slice is great. It adds 10 points.'],
    ['The second slice', COL.amber, 'The second is still good, but it adds only 8. Total utility is now 18.'],
    ['And so on', COL.amber, 'Every slice adds less than the one before. By the sixth, you get nothing more from it.'],
    ['Total vs. marginal', COL.blue, 'Total utility keeps rising as long as marginal utility is positive, but it rises more slowly.'],
    ['The law', COL.ink, 'This is the law of diminishing marginal utility.'],
    ['Why it matters', COL.red, 'If each slice is worth less to you, you will buy another only at a lower price. Demand slopes down.'],
  ]) });
const SceneReturns = () => TotalMarginal({
  title: 'The Law of Diminishing Returns', marg: [8, 12, 16, 13, 9, 5, 1], ymT: 74, ymM: 19, x: 'Workers', hA: 'Total product', hB: 'Marginal product', turn: 3, note: [5.6, 16.4, 'Diminishing returns', 4],
  captions: caps(38, [
    ['A small bakery', COL.body, 'The kitchen and ovens are fixed. The only way to bake more today is to add workers.'],
    ['One worker', COL.green, 'One worker does every job alone and bakes 8 cakes a day.'],
    ['A second worker', COL.green, 'With two, they can split up the work. The second adds 12 more cakes.'],
    ['More workers', COL.slate, 'The third adds 16. After that, each new worker adds less than the one before.'],
    ['Diminishing returns', COL.amber, 'The kitchen is getting crowded, and people are waiting for the same ovens.'],
    ['A common mistake', COL.ink, 'Later workers are not worse at the job. They just have less equipment to work with.'],
    ['Why it matters', COL.red, 'When each worker adds less output, each extra cake costs more. This is why marginal cost rises.'],
  ]) });

// ── UTILITY-MAXIMIZING RULE ──────────────────────────────────────────────────
// Same prices and budget as the Budget Line scene: popcorn $4, coke $2, $24 to spend.
function SceneUtilityRule() {
  const t = useTime(), A = scaleFor(215, 235, 400, 400, 5.4, 12.5), B = scaleFor(785, 235, 400, 400, 8.4, 12.5), ax = io(t, 0.6, 1.8);
  const pop = [10, 8, 6, 4, 2], cok = [11, 10, 9, 8, 7, 6, 5, 4];
  const buy = [['c', 0], ['p', 0], ['c', 1], ['c', 2], ['p', 1], ['c', 3], ['c', 4], ['p', 2], ['c', 5]];
  const when = [bt(3), bt(4), bt(4) + 1.6, bt(5), bt(5) + 1.1, bt(5) + 2.2, bt(5) + 3.3, bt(6), bt(6) + 1.4];
  const got = (g, i) => { const k = buy.findIndex((b) => b[0] === g && b[1] === i); return k < 0 ? 0 : prog(t, when[k], when[k] + 0.5); };
  const spent = buy.reduce((v, b, k) => v + (t >= when[k] ? (b[0] === 'p' ? 4 : 2) : 0), 0), bars = show(t, 1), eq = show(t, 7);
  const group = (s, arr, g, c) => arr.map((m, i) => (
    <g key={i}><rect x={s.X(i + 0.58)} y={s.Y(m * bars)} width={s.X(0.84) - s.X(0)} height={s.B - s.Y(m * bars)} rx={4} fill={COL.faint} opacity={0.3} />
      <rect x={s.X(i + 0.58)} y={s.Y(m)} width={s.X(0.84) - s.X(0)} height={s.B - s.Y(m)} rx={4} fill={c} opacity={0.75 * got(g, i)} /></g>));
  return (
    <Stage title="The Utility-Maximizing Rule" svg={
      <g>
        {panelAxes(A, ax)}{panelAxes(B, ax)}{group(A, pop, 'p', COL.amber)}{group(B, cok, 'c', COL.red)}
        {ln(A, [0, 6], [5.3, 6], COL.green, eq, { w: 4, dash: '10 9' })}{ln(B, [0, 6], [8.3, 6], COL.green, eq, { w: 4, dash: '10 9' })}
      </g>}
      captions={caps(46, [
        ['Movie snacks', COL.body, 'You have $24. Popcorn costs $4 and a coke costs $2. How should you spend it?'],
        ['Bang for your buck', COL.slate, 'Divide each item’s marginal utility by its price. The bars show utility per dollar.'],
        ['The strategy', COL.ink, 'Always buy whatever gives you the most utility for your next dollar.'],
        ['First pick', COL.red, 'The first coke offers 11 per dollar. Popcorn offers 10. Buy the coke.'],
        ['A tie', COL.amber, 'Now the first popcorn and second coke both give 10 per dollar, so buy both.'],
        ['Keep going', COL.slate, 'Keep choosing the tallest bar that is left.'],
        ['The last dollars', COL.slate, 'The third popcorn and sixth coke use up the $24.'],
        ['The rule', COL.green, 'The last dollar spent on each good gives the same utility: 6. No other mix does better.'],
        ['If a price falls', COL.ink, 'If popcorn got cheaper, its utility per dollar would rise, and you would buy more of it.'],
      ])}>
      {[[A, 'Popcorn, $4 each', 'Tubs', 5], [B, 'Coke, $2 each', 'Cups', 8]].map(([s, h, x, n], k) => (
        <React.Fragment key={k}>{tx(s.L + s.W / 2, 128, h, { size: 26, o: ax, color: COL.ink })}{tx(s.L + 14, 196, 'Utility per dollar', { size: 21, weight: 700, align: 'left', color: COL.body, o: ax })}
          {tx(s.R + 26, s.B + 66, x, { size: 21, weight: 700, align: 'right', color: COL.body, o: ax })}
          {Array.from({ length: n }, (_, i) => <React.Fragment key={i}>{tx(s.X(i + 1), s.B + 28, String(i + 1), { size: 22, o: bars })}{tx(s.X(i + 1), s.Y((k ? cok : pop)[i]) - 18, String((k ? cok : pop)[i]), { size: 22, o: bars })}</React.Fragment>)}
        </React.Fragment>))}
      {tx(700, 758, `Money left: $${24 - spent}`, { size: 27, o: show(t, 2), color: spent === 24 ? DKG : COL.ink })}
    </Stage>
  );
}

// ── SHORT-RUN COST CURVES ────────────────────────────────────────────────────
function SceneCosts() {
  const t = useTime(), s = mainScale(10.8, 31), f = inn(t, 1), v = inn(t, 2), a = inn(t, 3), m = inn(t, 4), x1 = show(t, 5), x2 = show(t, 5, 1.6);
  return (
    <Stage title="Short-Run Cost Curves" xt="Quantity" yt="Cost per unit" svg={
      <g>
        <Trace s={s} f={(q) => FCOST / q} x0={1.75} x1={10.3} color={COL.faint} p={f} /><Trace s={s} f={cAVC} x0={0.4} x1={10.3} color={COL.indigo} p={v} />
        <Trace s={s} f={cATC} x0={2.45} x1={10.3} color={COL.blue} p={a} /><Trace s={s} f={cMC} x0={0.4} x1={10.3} color={COL.red} p={m} />
        {gd(s, 6, 6.8, x1, COL.indigo, 'v')}{gd(s, 8, 14, x2, COL.blue, 'v')}{pip(s.X(6), s.Y(6.8), x1, COL.indigo)}{pip(s.X(8), s.Y(14), x2, COL.blue)}
        <g opacity={show(t, 6, 0, bt(7))}>{between(s, cATC, cMC, 2.45, 8, COL.green, 0.13)}</g><g opacity={show(t, 7)}>{between(s, cMC, cATC, 8, 10.3, COL.amber, 0.22)}</g>
      </g>}
      captions={caps(44, [
        ['Costs per unit', COL.body, 'These curves show what each unit costs at different levels of output.'],
        ['Average fixed cost', COL.body, 'Fixed costs are spread over more units as output grows, so AFC keeps falling.'],
        ['Average variable cost', COL.indigo, 'AVC falls at first, then rises once diminishing returns set in.'],
        ['Average total cost', COL.blue, 'Add the two together to get ATC. The gap between ATC and AVC is AFC.'],
        ['Marginal cost', COL.red, 'MC is the cost of making one more unit. It dips, then climbs.'],
        ['The key crossing', COL.ink, 'MC crosses both AVC and ATC at their lowest points. That is not a coincidence.'],
        ['MC below average', COL.green, 'When the next unit costs less than the average, it pulls the average down.'],
        ['MC above average', COL.amber, 'When the next unit costs more, it pulls the average up. Grades work the same way.'],
      ])}>
      {curveName(s.X(10.3) + 12, s.Y(FCOST / 10.3), 'AFC', COL.body, prog(f, 0.85, 1))}{curveName(s.X(10.3) + 12, s.Y(cAVC(10.3)), 'AVC', COL.indigo, prog(v, 0.85, 1))}
      {curveName(s.X(10.3) + 12, s.Y(cATC(10.3)), 'ATC', COL.blue, prog(a, 0.85, 1))}{curveName(s.X(10.3) + 12, s.Y(cMC(10.3)), 'MC', COL.red, prog(m, 0.85, 1))}
      {tx(s.X(6), PB + 30, 'Lowest AVC', { size: 21, o: x1, color: COL.indigo })}{tx(s.X(8) + 10, PB + 30, 'Lowest ATC', { size: 21, o: x2, color: COL.blue })}
    </Stage>
  );
}

// ── LONG-RUN AVERAGE TOTAL COST ──────────────────────────────────────────────
function SceneScale() {
  const t = useTime(), s = mainScale(11, 16), L = (x) => 5.5 + (x < 4 ? 0.85 * (4 - x) ** 2 : x > 7 ? 0.62 * (x - 7) ** 2 : 0), dL = (x) => (x < 4 ? -1.7 * (4 - x) : x > 7 ? 1.24 * (x - 7) : 0);
  const plants = [[1.3, 0.75], [2.4, 1], [4, 1.3], [5.5, 1.3], [7, 1.3], [8.6, 1.1], [9.9, 0.8]], lr = inn(t, 3);
  const z = (a, b, c, k) => <rect x={s.X(a)} y={PT - 10} width={s.X(b) - s.X(a)} height={PB - PT + 10} fill={c} opacity={0.1 * show(t, k)} />;
  return (
    <Stage title="Economies and Diseconomies of Scale" xt="Quantity" yt="Average total cost" svg={
      <g>
        {z(0.5, 4, COL.green, 4)}{z(4, 7, COL.blue, 5)}{z(7, 10.6, COL.amber, 6)}
        {plants.map(([c, w], i) => <g key={i} opacity={1 - 0.35 * lr}><Trace s={s} f={(x) => L(c) + dL(c) * (x - c) + 2.4 * (x - c) ** 2} x0={c - w * 0.85} x1={c + w} color={i < 1 ? COL.indigo : COL.faint} w={4} p={i < 1 ? inn(t, 1) : inn(t, 2, (i - 1) * 0.35)} /></g>)}
        <Trace s={s} f={L} x0={0.75} x1={10.5} color={COL.blue} p={lr} w={6} />
      </g>}
      captions={caps(39, [
        ['The long run', COL.body, 'In the long run, a firm can choose any size of plant. How does size affect cost?'],
        ['A small plant', COL.indigo, 'Each plant has its own short-run cost curve. This one is small and expensive to run.'],
        ['Many choices', COL.body, 'Larger plants have curves of their own.'],
        ['The long-run curve', COL.blue, 'The long-run curve traces the lowest cost of making each quantity, using the best plant for it.'],
        ['Economies of scale', DKG, 'At first, getting bigger lowers cost, thanks to specialization and better equipment.'],
        ['Constant returns', COL.blue, 'Over a middle range, size makes little difference to cost.'],
        ['Diseconomies of scale', COL.amber, 'Eventually a firm is so large that it is hard to manage, and cost per unit rises.'],
      ])}>
      {curveName(s.X(10.5) + 12, s.Y(L(10.5)) + 4, 'LRATC', COL.blue, prog(lr, 0.85, 1))}
      {tx(s.X(2.25), PB + 30, 'Economies of scale', { size: 23, o: show(t, 4), color: DKG })}{tx(s.X(5.5), PB + 30, 'Constant returns', { size: 23, o: show(t, 5), color: COL.blue })}{tx(s.X(8.75), PB + 30, 'Diseconomies of scale', { size: 23, o: show(t, 6), color: COL.amber })}
    </Stage>
  );
}

// ── PURE COMPETITION: ONE FIRM ───────────────────────────────────────────────
function SceneCompFirm() {
  const t = useTime(), s = mainScale(10.8, 31), ml = inn(t, 1), m = inn(t, 2), q0 = show(t, 3), a = inn(t, 4), d5 = inn(t, 5), d6 = inn(t, 6), d7 = inn(t, 7), v = inn(t, 6);
  const P = 20 - 6 * d5 - 4 * d6 - 4.6 * d7, shut = P < 6.8, q = shut ? 6 : qForMC(P), c = cATC(q), on = q0 * (shut ? 0 : 1), pr = show(t, 4, 1.4);
  const lab = P > c + 0.3 ? 'Profit' : P < c - 0.3 ? 'Loss' : '';
  return (
    <Stage title="Pure Competition · Profit, Loss, and Shutdown" xt="Quantity" yt="Price and cost" svg={
      <g>
        {rectOn(s, 0, Math.min(P, c), q, Math.max(P, c), P > c ? COL.green : COL.amber, 0.24 * pr * (shut ? 0 : 1))}
        <Trace s={s} f={cMC} x0={0.4} x1={10.3} color={COL.blue} p={m} /><Trace s={s} f={cATC} x0={2.45} x1={10.3} color={COL.indigo} p={a} /><Trace s={s} f={cAVC} x0={0.4} x1={10.3} color={COL.faint} p={v} />
        {ln(s, [0, P], [10.6, P], COL.red, ml, { cap: 'butt' })}
        {on > 0 && gd(s, q, P, on, COL.slate, 'v')}{on > 0 && pip(s.X(q), s.Y(c), pr, COL.indigo)}{on > 0 && dot(s.X(q), s.Y(P), on)}
        {pip(s.X(6), s.Y(6.8), show(t, 7), COL.amber)}
      </g>}
      captions={caps(42, [
        ['One small firm', COL.body, 'In pure competition, each firm is one of many selling the same product.'],
        ['Price taker', COL.red, 'It can sell all it wants at the market price, so its demand is flat, and price equals MR.'],
        ['Marginal cost', COL.blue, 'Marginal cost shows what each additional unit costs to make.'],
        ['How much to produce?', COL.ink, 'Produce up to where MR = MC. Any unit past that costs more than it brings in.'],
        ['Profit', COL.green, 'Price is above ATC here, so the firm earns an economic profit: the shaded box.'],
        ['Break-even', COL.slate, 'If the price falls to the lowest ATC, economic profit is zero. That is a normal profit.'],
        ['A loss, but stay open', COL.amber, 'At a lower price the firm loses money, but it still covers its variable costs. It keeps operating.'],
        ['Shut down', COL.ink, 'Below the lowest AVC, it loses less by producing nothing. That point is the shutdown point.'],
      ])}>
      {curveName(s.X(10.6) + 12, s.Y(P), 'P = MR', COL.red, prog(ml, 0.85, 1))}{curveName(s.X(10.3) + 12, s.Y(cMC(10.3)) - 4, 'MC', COL.blue, prog(m, 0.85, 1))}
      {curveName(s.X(9.95), s.Y(cATC(9.95)) - 28, 'ATC', COL.indigo, prog(a, 0.85, 1) * (P > 14.5 && P < 17.5 ? 0 : 1), 'center')}{curveName(s.X(1.1), s.Y(cAVC(1.1)) + 4 - 26, 'AVC', COL.body, prog(v, 0.85, 1), 'left')}
      {tx(PL - 16, s.Y(P), 'P', { align: 'right', o: ml, color: COL.red })}{tx(s.X(q), PB + 30, 'Q', { o: on })}
      {tx(s.X(2.2), (s.Y(P) + s.Y(c)) / 2, lab, { o: pr * (shut ? 0 : 1), color: lab === 'Profit' ? DKG : COL.amber, size: 28 })}
      {tx(s.X(5.4), s.Y(6.8) - 75, 'Shutdown point', { o: show(t, 7), color: COL.amber, size: 24 })}{tx(PL + 24, s.Y(P) + 26, 'Q = 0', { o: shut ? prog(d7, 0.9, 1) : 0, align: 'left' })}
    </Stage>
  );
}

// ── PURE COMPETITION: LONG RUN ───────────────────────────────────────────────
function SceneCompLong() {
  const t = useTime(), A = scaleFor(215, 215, 400, 420, 10.6, 28), B = scaleFor(785, 215, 400, 420, 10.6, 28), ax = io(t, 0.6, 1.8);
  const c = inn(t, 0, 1.4), e = show(t, 1), f = inn(t, 1), pr = show(t, 2), en = io(t, bt(4), bt(4) + 3.8), P = 20 - 6 * en, xm = 4 + 4 * en, q = qForMC(P), b = 14 - 12 * en, G = COL.green;
  const sl = (k) => { const x0 = Math.max(0, (1 - k) / 1.5), x1 = Math.min(10, (27 - k) / 1.5); return [[x0, k + 1.5 * x0], [x1, k + 1.5 * x1]]; }, S0 = sl(14), S1 = sl(b);
  return (
    <Stage title="Pure Competition in the Long Run" svg={
      <g>
        {panelAxes(A, ax)}{panelAxes(B, ax)}
        {rectOn(B, 0, cATC(q), q, P, G, 0.25 * pr)}
        {ln(A, [0.3, 25.55], [10.2, 10.7], COL.red, c)}{ln(A, S0[0], S0[1], COL.blue, c, { o: 1 - 0.6 * en, dash: en > 0.05 ? '2 12' : undefined })}{en > 0 && ln(A, S1[0], S1[1], COL.blue)}
        <line x1={A.L} x2={B.X(10.3)} y1={A.Y(P)} y2={A.Y(P)} stroke={COL.slate} strokeWidth={2.5} strokeDasharray="6 8" opacity={e} />
        {gd(A, xm, P, e, COL.slate, 'v')}{pip(A.X(xm), A.Y(P), e)}
        <Trace s={B} f={cMC} x0={0.4} x1={10.1} color={COL.blue} p={f} /><Trace s={B} f={cATC} x0={2.8} x1={10.2} color={COL.indigo} p={f} />
        {ln(B, [0, P], [10.3, P], COL.red, f, { cap: 'butt', w: 4 })}{gd(B, q, P, e, COL.slate, 'v')}{pip(B.X(q), B.Y(P), e)}
      </g>}
      captions={caps(39, [
        ['Market and firm', COL.body, 'The market on the left sets the price. One small firm on the right takes that price as given.'],
        ['The short run', COL.red, 'At this price, the firm produces where price equals marginal cost.'],
        ['Economic profit', G, 'Price is above average total cost, so the firm earns an economic profit.'],
        ['Others notice', COL.amber, 'Entry is free, so the profit attracts new firms to the industry.'],
        ['Entry', COL.blue, 'As firms enter, market supply shifts right and the price falls. Each firm’s profit shrinks.'],
        ['Long-run equilibrium', COL.ink, 'Entry stops when economic profit reaches zero. Price equals the lowest ATC.'],
        ['The reverse', COL.slate, 'Losses work the other way: firms leave, supply falls, and the price rises until losses end.'],
      ])}>
      {[[A, 'The market'], [B, 'One firm']].map(([s, h], k) => (<React.Fragment key={k}>{tx(s.L + s.W / 2, 128, h, { size: 26, o: ax, color: COL.ink })}{tx(s.L + 14, 178, k ? 'Price and cost' : 'Price', { size: 21, weight: 700, align: 'left', color: COL.body, o: ax })}
        {tx(s.R + 26, s.B + 66, 'Quantity', { size: 21, weight: 700, align: 'right', color: COL.body, o: ax })}</React.Fragment>))}
      {curveName(A.X(10.2) + 8, A.Y(10.7) + 6, 'D', COL.red, prog(c, 0.8, 1))}{curveName(A.X(S0[1][0]) + 8, A.Y(S0[1][1]) - 4, en > 0 ? 'S₀' : 'S', COL.blue, prog(c, 0.8, 1) * (1 - 0.45 * en))}{curveName(A.X(10) + 10, A.Y(17) - 6, 'S₁', COL.blue, prog(en, 0.9, 1))}
      {tx(A.L - 14, A.Y(P), 'P', { align: 'right', o: e })}{tx(B.X(q), B.B + 28, 'q', { o: e })}{tx(A.X(xm), A.B + 28, 'Q', { o: e })}
      {curveName(B.X(10.1) + 8, B.Y(cMC(10.1)) + 2, 'MC', COL.blue, prog(f, 0.85, 1))}{curveName(B.X(2.9) + 14, B.Y(cATC(2.9)) - 2, 'ATC', COL.indigo, prog(f, 0.85, 1))}
      {tx(B.X(1.75), (B.Y(P) + B.Y(cATC(q))) / 2, 'Profit', { o: pr * (1 - prog(en, 0.3, 0.6)), color: DKG, size: 24 })}{tx(B.X(4.2), B.Y(14) + 28, 'Zero economic profit', { o: show(t, 5), color: DKG, size: 22 })}
    </Stage>
  );
}

// ── MONOPOLY ─────────────────────────────────────────────────────────────────
// D: P = 30 - 2Q. MR = MC at Q = 5.87 (P = 18.25). P = MC at Q = 8, P = 14.
const MQ = (0.8 + Math.sqrt(0.64 + 38.4)) / 1.2;
function SceneMonopoly() {
  const t = useTime(), s = mainScale(11.4, 32), D = (q) => 30 - 2 * q, d = inn(t, 0, 1), mr = inn(t, 1), mc = inn(t, 2), q0 = show(t, 2, 1.8), p0 = show(t, 3), at = inn(t, 4), pr = show(t, 4, 1.5), cp = show(t, 5), dw = show(t, 6), P = D(MQ);
  return (
    <Stage title="How a Monopoly Sets Price and Output" xt="Quantity" yt="Price and cost" svg={
      <g>
        {rectOn(s, 0, cATC(MQ), MQ, P, COL.green, 0.24 * pr * (1 - 0.6 * cp))}{between(s, D, cMC, MQ, 8, COL.amber, 0.45 * dw)}
        {ln(s, [0.3, 29.4], [11.2, 7.6], COL.red, d)}{ln(s, [0.3, 28.8], [7.5, 0], COL.indigo, mr)}
        <Trace s={s} f={cMC} x0={0.4} x1={10.4} color={COL.blue} p={mc} /><Trace s={s} f={cATC} x0={2.35} x1={10.8} color={COL.faint} p={at} />
        {gd(s, MQ, P, p0)}{gd(s, MQ, cMC(MQ), q0, COL.slate, 'v')}{pip(s.X(MQ), s.Y(cMC(MQ)), q0, COL.indigo)}{gd(s, 8, 14, cp, COL.green)}{pip(s.X(8), s.Y(14), cp, COL.green)}{dot(s.X(MQ), s.Y(P), p0)}
      </g>}
      captions={caps(43, [
        ['The whole market', COL.body, 'A monopoly is the only seller, so it faces the entire downward-sloping demand curve.'],
        ['Marginal revenue', COL.indigo, 'To sell one more unit, it must lower the price on every unit. So MR falls below demand.'],
        ['Step 1: quantity', COL.blue, 'Like any firm, it produces where MR = MC. That sets the quantity, Qₘ.'],
        ['Step 2: price', COL.red, 'Then go up to the demand curve to find the most buyers will pay for that quantity: Pₘ.'],
        ['Profit', COL.green, 'Price is above ATC here, so the monopoly earns an economic profit.'],
        ['Compared with competition', COL.green, 'With price equal to marginal cost, output would be higher, at Qc, and the price lower, at Pc.'],
        ['Deadweight loss', COL.amber, 'Units between Qₘ and Qc are worth more than they cost, but they never get made.'],
        ['A common mistake', COL.ink, 'Do not read the price where MR crosses MC. Always go up to the demand curve.'],
      ])}>
      {curveName(s.X(11.2) + 10, s.Y(7.6), 'D', COL.red, prog(d, 0.85, 1))}{curveName(s.X(7.0) + 16, s.Y(2) - 4, 'MR', COL.indigo, prog(mr, 0.85, 1))}{curveName(s.X(10.4) + 10, s.Y(cMC(10.4)) - 4, 'MC', COL.blue, prog(mc, 0.85, 1))}{curveName(s.X(10.8) + 10, s.Y(cATC(10.8)) + 2, 'ATC', COL.body, prog(at, 0.85, 1))}
      {tx(PL - 16, s.Y(P), subSym('P', 'm'), { align: 'right', o: p0 })}{tx(s.X(MQ), PB + 30, subSym('Q', 'm'), { o: q0 })}{tx(PL - 16, s.Y(14), subSym('P', 'c'), { align: 'right', o: cp, color: COL.green })}{tx(s.X(8), PB + 30, subSym('Q', 'c'), { o: cp, color: COL.green })}
      {tx(s.X(1.9), (s.Y(P) + s.Y(cATC(MQ))) / 2, 'Profit', { o: pr * (1 - 0.4 * cp), color: DKG, size: 26 })}{tx(s.X(6.4), s.Y(23.6), 'Deadweight loss', { o: dw, color: COL.amber, size: 24, align: 'left' })}
      <svg width="1400" height="1000" style={{ position: 'absolute', inset: 0 }}><line x1={s.X(7.3)} y1={s.Y(22.6)} x2={s.X(6.9)} y2={s.Y(12.6)} stroke={COL.amber} strokeWidth={2.5} opacity={dw} /></svg>
    </Stage>
  );
}

// ── REGULATING A NATURAL MONOPOLY ────────────────────────────────────────────
// D: P = 30 - 2Q, MC = 6, ATC = 6 + 40/Q. Unregulated (6, 18); fair return (10, 10); P = MC (12, 6).
function SceneNatural() {
  const t = useTime(), s = mainScale(14.6, 32), A = (q) => 6 + 40 / q, d = inn(t, 0, 1), c = inn(t, 1), mr = inn(t, 2), a = show(t, 2, 1.8), b = show(t, 3), loss = show(t, 4), f = show(t, 5);
  const P = [[6, 18, a, COL.indigo], [12, 6, b, COL.blue], [10, 10, f, COL.green]];
  return (
    <Stage title="Regulating a Natural Monopoly" xt="Quantity" yt="Price and cost" svg={
      <g>
        {rectOn(s, 0, 6, 12, A(12), COL.amber, 0.28 * loss * (1 - 0.8 * f))}
        {ln(s, [0.3, 29.4], [14.4, 1.2], COL.red, d)}<Trace s={s} f={A} x0={1.65} x1={14.4} color={COL.body} p={c} />{ln(s, [0, 6], [14.4, 6], COL.blue, c)}{ln(s, [0.3, 28.8], [7.5, 0], COL.indigo, mr, { o: 0.75 })}
        {P.map(([x, y, o, k], i) => <g key={i}>{gd(s, x, y, o, k)}{pip(s.X(x), s.Y(y), o, k)}</g>)}
      </g>}
      captions={caps(38, [
        ['A water utility', COL.body, 'Some markets are cheapest to serve with one firm. Think of water pipes under a city.'],
        ['Falling average cost', COL.body, 'The pipes cost a lot, but each extra gallon is cheap. So ATC keeps falling as output grows.'],
        ['No regulation', COL.indigo, 'Left alone, the firm produces where MR = MC and charges a high price, P₁.'],
        ['Price at marginal cost', COL.blue, 'Regulators could set the price equal to marginal cost, at P₂. That is the efficient quantity.'],
        ['The problem', COL.amber, 'But P₂ is below average total cost, so the firm would lose money on every unit.'],
        ['Fair-return price', COL.green, 'Setting the price equal to ATC, at P₃, lets the firm break even, with somewhat less output.'],
        ['The dilemma', COL.ink, 'Regulators must choose between the efficient quantity and a price the firm can survive on.'],
      ])}>
      {curveName(s.X(14.4) + 8, s.Y(1.2) - 16, 'D', COL.red, prog(d, 0.85, 1))}{curveName(s.X(14.4) + 8, s.Y(A(14.4)) - 12, 'ATC', COL.body, prog(c, 0.85, 1))}{curveName(s.X(14.4) + 8, s.Y(6) + 6, 'MC', COL.blue, prog(c, 0.85, 1))}{curveName(s.X(7.0) + 14, s.Y(2) - 2, 'MR', COL.indigo, prog(mr, 0.85, 1))}
      {['P₁', 'P₂', 'P₃'].map((l, i) => <React.Fragment key={i}>{tx(PL - 16, s.Y(P[i][1]), l, { align: 'right', o: P[i][2], color: P[i][3] })}{tx(s.X(P[i][0]), PB + 30, ['Q₁', 'Q₂', 'Q₃'][i], { o: P[i][2], color: P[i][3] })}</React.Fragment>)}
      {tx(s.X(3.2), s.Y(7.7), 'Loss', { o: loss * (1 - f), color: COL.amber, size: 25 })}
    </Stage>
  );
}

// ── MONOPOLISTIC COMPETITION ─────────────────────────────────────────────────
// Long-run demand is tangent to ATC at Q = 6, where MR = MC holds automatically.
function SceneMonoComp() {
  const t = useTime(), s = mainScale(10.8, 31), k = FCOST / 36, bL = cATC(6) + k * 6, en = io(t, bt(3), bt(3) + 3.8), b = lerp(29.4, bL, en);
  const q = (4.8 - 2 * k + Math.sqrt((4.8 - 2 * k) ** 2 + 2.4 * (b - 14))) / 1.2, P = b - k * q, d = inn(t, 0, 1), c = inn(t, 1), o = show(t, 1, 1.4), pr = show(t, 2), ex = show(t, 5);
  const dl = (z) => [[0.2, z - k * 0.2], [10.5, z - k * 10.5]], ml = (z) => [[0.2, z - 2 * k * 0.2], [Math.min(10.5, z / (2 * k)), Math.max(0, z - 2 * k * 10.5)]], D0 = dl(29.4), D1 = dl(b), M1 = ml(b);
  return (
    <Stage title="Monopolistic Competition in the Long Run" xt="Quantity" yt="Price and cost" svg={
      <g>
        {rectOn(s, 0, Math.min(P, cATC(q)), q, P, COL.green, 0.24 * pr)}
        {en > 0 && ln(s, D0[0], D0[1], COL.red, 1, { o: 0.4, dash: '2 12' })}{ln(s, D1[0], D1[1], COL.red, d)}{ln(s, M1[0], M1[1], COL.indigo, d, { w: 4 })}
        <Trace s={s} f={cMC} x0={0.4} x1={10.3} color={COL.blue} p={c} /><Trace s={s} f={cATC} x0={2.45} x1={10.3} color={COL.body} p={c} />
        {gd(s, q, P, o)}{pip(s.X(q), s.Y(cMC(q)), o, COL.indigo)}{gd(s, 8, 14, ex, COL.amber, 'v')}{pip(s.X(8), s.Y(14), ex, COL.amber)}{dot(s.X(q), s.Y(P), o)}
        <g opacity={ex}>{hArrow(PB - 20, s.X(6) + 4, s.X(8) - 4, COL.amber)}</g>
      </g>}
      captions={caps(39, [
        ['A coffee shop', COL.body, 'Its coffee is a little different from its rivals’, so its demand curve slopes down.'],
        ['The short run', COL.blue, 'It produces where MR = MC, then charges the price on the demand curve.'],
        ['Profit', COL.green, 'Here price is above ATC, so the shop earns an economic profit.'],
        ['Entry', COL.red, 'New shops open nearby and take some of its customers, so its demand shifts left.'],
        ['The long run', COL.ink, 'Entry stops when demand just touches the ATC curve. Economic profit is zero.'],
        ['Excess capacity', COL.amber, 'The shop makes less than the quantity that would minimize ATC. Think of empty tables.'],
        ['The trade-off', COL.slate, 'Price is also above marginal cost. That inefficiency is what we pay for variety.'],
      ])}>
      {curveName(s.X(10.5) + 10, s.Y(D1[1][1]), en > 0 ? 'D₁' : 'D', COL.red, prog(d, 0.85, 1))}{en > 0.6 && curveName(s.X(10.5) + 10, s.Y(D0[1][1]) - 14, 'D₀', COL.red, 0.5)}
      {curveName(s.X(3) - 8, s.Y(b - 6 * k) + 22, 'MR', COL.indigo, prog(d, 0.85, 1), 'right')}{curveName(s.X(10.3) + 10, s.Y(cMC(10.3)) - 2, 'MC', COL.blue, prog(c, 0.85, 1))}{curveName(s.X(2.6) + 14, s.Y(cATC(2.6)) - 4, 'ATC', COL.body, prog(c, 0.85, 1))}
      {tx(PL - 16, s.Y(P), 'P', { align: 'right', o })}{tx(s.X(q), PB + 30, 'Q', { o })}{tx(s.X(8), PB + 30, 'Lowest ATC', { size: 21, o: ex, color: COL.amber })}
      {tx(s.X(3.6), (s.Y(P) + s.Y(cATC(q))) / 2, 'Profit', { o: pr * (1 - prog(en, 0.2, 0.5)), color: DKG, size: 26 })}
    </Stage>
  );
}

// ── PRISONER'S DILEMMA ───────────────────────────────────────────────────────
function ScenePrisoner() {
  const t = useTime(), X = [470, 830], Y = [250, 480], W = 340, H = 210, o = show(t, 0, 0.4), v = show(t, 1);
  const cell = [[[10, 10], [4, 14]], [[14, 4], [6, 6]]];      // [row A][col B] = [A, B] profits in $ thousands
  const hi = (r, c, col, a, b) => <rect x={X[c]} y={Y[r]} width={W} height={H} fill={col} opacity={0.2 * show(t, a, 0, b)} />;
  const ring = (r, c, side, col, a, d, b) => <circle cx={X[c] + (side ? 250 : 90)} cy={Y[r] + 105} r={50} fill="none" stroke={col} strokeWidth={5} opacity={show(t, a, d, b)} />;
  return (
    <Stage title="The Prisoner’s Dilemma" svg={
      <g>
        {hi(0, 0, COL.green, 2, bt(3))}{hi(0, 0, COL.green, 6)}{hi(1, 1, COL.amber, 5)}
        <g opacity={o} fill="none" stroke={COL.axis} strokeWidth={3}>{[0, 1].map((r) => [0, 1].map((c) => <rect key={r + '' + c} x={X[c]} y={Y[r]} width={W} height={H} rx={4} />))}</g>
        {ring(1, 0, 0, COL.blue, 3, 0.4)}{ring(1, 1, 0, COL.blue, 3, 2)}{ring(0, 1, 1, COL.red, 4, 0.4)}{ring(1, 1, 1, COL.red, 4, 2)}
      </g>}
      captions={caps(40, [
        ['Two rivals', COL.body, 'Two gas stations face each other across a street. Each can set a high price or a low price.'],
        ['The payoffs', COL.slate, 'Each box shows profits in thousands of dollars: Station A on the left, Station B on the right.'],
        ['Best together', COL.green, 'If both keep prices high, each earns 10. Together, that is the best they can do.'],
        ['Station A’s choice', COL.blue, 'Whatever B does, A earns more with a low price: 14 beats 10, and 6 beats 4.'],
        ['Station B’s choice', COL.red, 'B faces the same payoffs, so it also does better with a low price either way.'],
        ['The outcome', COL.amber, 'Both choose low and earn 6. Neither can do better by changing alone. This is a Nash equilibrium.'],
        ['The dilemma', COL.ink, 'Each made its best choice, yet both would be better off at 10. That is why agreements fall apart.'],
      ])}>
      {tx(820, 138, 'Station B', { size: 30, color: COL.red, o })}{tx(X[0] + W / 2, 212, 'High price', { size: 25, color: COL.red, o })}{tx(X[1] + W / 2, 212, 'Low price', { size: 25, color: COL.red, o })}
      {tx(215, 465, 'Station A', { size: 30, color: COL.blue, o })}{tx(446, Y[0] + 105, 'High price', { size: 25, color: COL.blue, align: 'right', o })}{tx(446, Y[1] + 105, 'Low price', { size: 25, color: COL.blue, align: 'right', o })}
      {[0, 1].map((r) => [0, 1].map((c) => <React.Fragment key={r + '' + c}>{tx(X[c] + 90, Y[r] + 105, String(cell[r][c][0]), { size: 46, color: COL.blue, o: v })}{tx(X[c] + 250, Y[r] + 105, String(cell[r][c][1]), { size: 46, color: COL.red, o: v })}</React.Fragment>))}
      {tx(X[1] + W / 2, Y[1] + H + 34, 'Nash equilibrium', { size: 25, color: COL.amber, o: show(t, 5, 0.8) })}
    </Stage>
  );
}

// ── KINKED DEMAND ────────────────────────────────────────────────────────────
function SceneKinked() {
  const t = useTime(), s = mainScale(1, 1), U = (x) => 0.725 - 0.35 * x, Lw = (x) => 1.05 - x, e = show(t, 0, 1), up = inn(t, 1), dn = inn(t, 2), k = show(t, 3), mr = inn(t, 4), mc = inn(t, 5), mv = io(t, bt(6), bt(6) + 2.4);
  const m = (z) => (x) => z + 0.25 * (x - 0.5) + 0.9 * (x - 0.5) ** 2, z = 0.13 + 0.18 * mv;
  return (
    <Stage title="The Kinked Demand Curve" xt="Quantity" yt="Price" svg={
      <g>
        <g opacity={1 - 0.25 * k}>{ln(s, [0.03, U(0.03)], [0.5, 0.55], COL.red, up)}{ln(s, [0.5, 0.55], [0.97, Lw(0.97)], COL.red, dn)}</g>
        {ln(s, [0.5, 0.55], [0.95, U(0.95)], COL.faint, k, { dash: '4 11', w: 4 })}{ln(s, [0.5, 0.55], [0.14, Lw(0.14)], COL.faint, k, { dash: '4 11', w: 4 })}
        {ln(s, [0.03, 0.725 - 0.021], [0.5, 0.375], COL.indigo, mr)}{ln(s, [0.5, 0.375], [0.5, 0.05], COL.indigo, prog(mr, 0.5, 1), { dash: '8 8', w: 4 })}{ln(s, [0.5, 0.05], [0.525, 0], COL.indigo, prog(mr, 0.8, 1))}
        {mc > 0 && mv > 0 && <g opacity={0.4}><Trace s={s} f={m(0.13)} x0={0.12} x1={0.92} color={COL.blue} /></g>}<Trace s={s} f={m(z)} x0={0.12} x1={0.92} color={COL.blue} p={mc} />
        {gd(s, 0.5, 0.55, e)}{dot(s.X(0.5), s.Y(0.55), e)}
      </g>}
      captions={caps(41, [
        ['An oligopoly', COL.body, 'One of a few large firms is charging P*. Should it change its price?'],
        ['Raise the price?', COL.red, 'Rivals keep their prices where they are, and customers leave. Above P*, demand is elastic.'],
        ['Cut the price?', COL.red, 'Rivals match the cut, so the firm gains few customers. Below P*, demand is much less elastic.'],
        ['The kink', COL.ink, 'Together, these reactions put a kink in the demand curve at the current price.'],
        ['A gap in MR', COL.indigo, 'Because of the kink, marginal revenue drops straight down at Q*.'],
        ['Marginal cost', COL.blue, 'The MC curve passes through that gap, so Q* is still the most profitable quantity.'],
        ['Costs change', COL.blue, 'Even when costs rise, MC can stay within the gap. The price stays at P*.'],
      ])}>
      {curveName(s.X(0.97) + 12, s.Y(0.08) - 6, 'D', COL.red, prog(dn, 0.85, 1))}{curveName(s.X(0.5) + 14, s.Y(0.09), 'MR', COL.indigo, prog(mr, 0.85, 1))}{curveName(s.X(0.92) + 12, s.Y(m(z)(0.92)), 'MC', COL.blue, prog(mc, 0.85, 1))}
      {tx(PL - 16, s.Y(0.55), 'P*', { align: 'right', o: e })}{tx(s.X(0.5), PB + 30, 'Q*', { o: e })}
      {tx(s.X(0.155), s.Y(0.755), 'Rivals ignore', { size: 23, o: show(t, 1, 0.8), color: COL.red })}{tx(s.X(0.665), s.Y(0.26), 'Rivals match', { size: 23, o: show(t, 2, 0.8), color: COL.red, align: 'right' })}
    </Stage>
  );
}

// ── HIRING RULE ──────────────────────────────────────────────────────────────
function SceneHiring() {
  const t = useTime(), s = mainScale(7.8, 48), R = [42, 36, 30, 24, 18, 12, 6], w = inn(t, 3), mv = io(t, bt(6), bt(6) + 2), W = 18 + 6 * mv, on = t >= bt(4), c = inn(t, 5), n = mv > 0.5 ? 4 : 5;
  return (
    <Stage title="How Many Workers to Hire" xt="Workers" yt="Dollars per hour" svg={
      <g>
        {R.map((v, i) => { const p = io(t, bt(1) + i * 0.4, bt(1) + 0.9 + i * 0.4), y = on && v >= W - 0.01; return <rect key={i} x={s.X(i + 0.6)} y={s.Y(v * p)} width={s.X(0.8) - s.X(0)} height={PB - s.Y(v * p)} rx={5} fill={y ? COL.green : COL.faint} opacity={y ? 0.4 : 0.28} />; })}
        {ln(s, [0, W], [7.6, W], COL.red, w, { cap: 'butt' })}{ln(s, [0.7, 43.8], [7.3, 4.2], COL.blue, c)}
        {mv > 0 && ln(s, [0, 18], [7.6, 18], COL.red, 1, { o: 0.35, dash: '2 12' })}
        {pip(s.X(48 / 6 - W / 6), s.Y(W), prog(c, 0.9, 1))}
      </g>}
      captions={caps(44, [
        ['A bike shop', COL.body, 'A shop assembles bikes and sells them for a fixed price. How many workers should it hire?'],
        ['Marginal revenue product', COL.slate, 'Each bar shows the revenue one more worker brings in per hour: that worker’s MRP.'],
        ['Why it falls', COL.slate, 'With the same tools to share, each new worker adds less output, so MRP declines.'],
        ['The wage', COL.red, 'The going wage is $18 an hour. That is the cost of one more worker, or MRC.'],
        ['The hiring rule', COL.green, 'Hire as long as MRP covers the wage. The fifth worker brings in exactly $18, so stop there.'],
        ['The demand for labor', COL.blue, 'The MRP curve shows how many workers the shop wants at each wage. It is the labor demand curve.'],
        ['If the wage rises', COL.red, 'At $24, the fifth worker no longer pays off. The shop hires four.'],
        ['The takeaway', COL.ink, 'Hiring follows the same logic as output: keep going until MRP = MRC.'],
      ])}>
      {R.map((v, i) => <React.Fragment key={i}>{tx(s.X(i + 1), PB + 30, String(i + 1), { o: prog(t, bt(1) + i * 0.4, bt(1) + 0.5 + i * 0.4), color: on && i + 1 === n ? DKG : COL.slate })}{tx(s.X(i + 1), s.Y(v) + 42, '$' + v, { size: 23, o: prog(t, bt(1) + 0.7 + i * 0.4, bt(1) + 1.1 + i * 0.4) })}</React.Fragment>)}
      {curveName(s.X(7.6) + 10, s.Y(W), 'Wage', COL.red, prog(w, 0.85, 1))}{tx(PL - 16, s.Y(W), '$' + (mv > 0.5 ? 24 : 18), { align: 'right', o: w, color: COL.red })}
      {curveName(s.X(1.2) + 16, s.Y(41) - 22, 'MRP = labor demand', COL.blue, prog(c, 0.8, 1))}
    </Stage>
  );
}

// ── MONOPSONY ────────────────────────────────────────────────────────────────
// S: w = 4 + 2L, MRC = 4 + 4L, MRP = 34 - 2L. Competitive (7.5, 19); monopsony L = 5, w = 14.
function SceneMonopsony() {
  const t = useTime(), s = mainScale(12, 38), d = inn(t, 0, 1), e = show(t, 1), c = inn(t, 2), q = show(t, 3), w = show(t, 4), g = show(t, 5);
  return (
    <Stage title="Monopsony in the Labor Market" xt="Workers hired" yt="Wage" svg={
      <g>
        {ln(s, [0.2, 4.4], [11.6, 27.2], COL.blue, d)}{ln(s, [0.2, 33.6], [11.6, 10.8], COL.red, d)}{ln(s, [0.2, 4.8], [8.1, 36.4], COL.indigo, c)}
        {gd(s, 7.5, 19, e * (q > 0 ? 0.6 : 1), COL.green)}{pip(s.X(7.5), s.Y(19), e, COL.green)}
        {gd(s, 5, 24, q, COL.slate, 'v')}{pip(s.X(5), s.Y(24), q, COL.indigo)}{gd(s, 5, 14, w)}{dot(s.X(5), s.Y(14), w)}
        <g opacity={g}>{hArrow(PB - 20, s.X(7.5) - 4, s.X(5) + 5, COL.amber)}{vArrow(PL + 24, s.Y(19), s.Y(14) - 4, COL.amber)}</g>
      </g>}
      captions={caps(41, [
        ['A labor market', COL.body, 'Labor demand is the MRP of workers. Labor supply shows the wage it takes to attract them.'],
        ['With competition', COL.green, 'With many employers, the wage is Wc and Lc workers are hired.'],
        ['A single employer', COL.indigo, 'Now suppose one company does all the hiring in town. To add a worker, it must raise pay for all.'],
        ['How many to hire', COL.indigo, 'So its MRC is above the wage. It hires only up to where MRP = MRC, at Lₘ.'],
        ['What wage to pay', COL.blue, 'Then it pays the lowest wage that attracts that many workers, read from the supply curve: Wₘ.'],
        ['The result', COL.amber, 'Compared with competition, fewer people are hired, and they are paid less.'],
        ['The mirror image', COL.ink, 'A monopoly sells less at a higher price. A monopsony buys less at a lower one.'],
      ])}>
      {curveName(s.X(11.6) + 10, s.Y(27.2), 'S', COL.blue, prog(d, 0.85, 1))}{curveName(s.X(11.6) + 10, s.Y(10.8), 'MRP', COL.red, prog(d, 0.85, 1))}{curveName(s.X(8.1) + 12, s.Y(36.4), 'MRC', COL.indigo, prog(c, 0.85, 1))}
      {tx(PL - 16, s.Y(19), subSym('W', 'c'), { align: 'right', o: e, color: COL.green })}{tx(s.X(7.5), PB + 30, subSym('L', 'c'), { o: e, color: COL.green })}{tx(PL - 16, s.Y(14), subSym('W', 'm'), { align: 'right', o: w })}{tx(s.X(5), PB + 30, subSym('L', 'm'), { o: q })}
    </Stage>
  );
}

// ── LORENZ CURVE ─────────────────────────────────────────────────────────────
// Example shares by fifth: 4, 8, 15, 23, 50 (Gini 0.43); second case 8, 12, 16, 22, 42 (Gini 0.31).
function SceneLorenz() {
  const t = useTime(), s = scaleFor(PL, PT, PH, PH, 100, 100), Q = [0, 20, 40, 60, 80, 100], A = [0, 4, 12, 27, 50, 100], B = [0, 8, 20, 36, 58, 100];
  const mv = io(t, bt(6), bt(6) + 2.4), C = A.map((v, i) => lerp(v, B[i], mv)), eq = inn(t, 1), l = inn(t, 3), ar = show(t, 4), gi = show(t, 5);
  const area = C.slice(1).reduce((v, y, i) => v + 0.2 * (y + C[i]) / 200, 0), gini = 1 - 2 * area, path = (z) => 'M' + z.map((v, i) => `${s.X(Q[i])} ${s.Y(v)}`).join('L');
  return (
    <Stage title="The Lorenz Curve and the Gini Ratio" xt="Share of households (%)" yt="Share of income (%)" svg={
      <g>
        {poly(s, Q.map((q, i) => [q, C[i]]), COL.amber, 0.28 * ar)}{poly(s, Q.map((q, i) => [q, C[i]]).concat([[100, 0]]), COL.blue, 0.1 * ar)}
        {ln(s, [0, 0], [100, 100], COL.body, eq, { w: 4 })}{mv > 0 && <path d={path(A)} fill="none" stroke={COL.red} strokeWidth={4} strokeDasharray="2 12" strokeLinecap="round" opacity={0.45} />}
        <path d={path(C)} fill="none" stroke={COL.red} strokeWidth={5} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - l} opacity={clamp(l * 8, 0, 1)} />
        {Q.slice(1, 5).map((q, i) => <g key={i}>{pip(s.X(q), s.Y(C[i + 1]), prog(l, 0.15 + 0.2 * i, 0.3 + 0.2 * i), COL.red)}</g>)}
        {gd(s, 40, 12, show(t, 3, 1.8, bt(4)), COL.red)}
      </g>}
      captions={caps(43, [
        ['Lining everyone up', COL.body, 'Rank households from lowest income to highest, then add up their share of all income.'],
        ['Perfect equality', COL.body, 'If everyone had the same income, 40% of households would have 40% of income: a straight line.'],
        ['An example', COL.slate, 'In this made-up economy, the bottom fifth of households gets 4% of income, and the top fifth gets 50%.'],
        ['The Lorenz curve', COL.red, 'Plotting the running totals gives the Lorenz curve. Here, the bottom 40% get just 12%.'],
        ['The gap', COL.amber, 'The more the curve bows away from the straight line, the more unequal incomes are.'],
        ['The Gini ratio', COL.amber, 'The Gini ratio is area A divided by A plus B. Zero is perfect equality, and 1 is perfect inequality.'],
        ['A change', COL.blue, 'If income becomes more equal, the curve moves toward the line and the Gini ratio falls.'],
        ['Keep in mind', COL.ink, 'The Gini ratio measures how income is shared. It does not say how much there is, or what is fair.'],
      ])}>
      {[20, 40, 60, 80, 100].map((v) => <React.Fragment key={v}>{tx(s.X(v), PB + 30, String(v), { size: 23, o: show(t, 0, 1) })}{tx(PL - 14, s.Y(v), String(v), { size: 23, align: 'right', o: show(t, 0, 1) })}</React.Fragment>)}
      {tx(s.X(46), s.Y(62), 'Perfect equality', { size: 24, align: 'right', color: COL.body, o: prog(eq, 0.8, 1) })}{tx(s.X(56), s.Y(41), 'A', { size: 32, color: COL.amber, o: ar })}{tx(s.X(82), s.Y(22), 'B', { size: 32, color: COL.blue, o: ar })}
      {tx(1010, s.Y(66), 'Gini ratio', { size: 26, color: COL.body, o: gi })}{tx(1010, s.Y(54), gini.toFixed(2), { size: 56, color: COL.amber, o: gi })}{tx(1010, s.Y(42), 'A ÷ (A + B)', { size: 26, color: COL.body, o: gi })}
    </Stage>
  );
}

const SCENES = {
  demandShift: { duration: 30, key: 'econ-demand-shift', Comp: SceneDemandShift },
  demandRegimes: { duration: 31, key: 'econ-demand-regimes', Comp: SceneDemandRegimes },
  budgetLine:  { duration: 30, key: 'econ-budget-line', Comp: SceneBudgetLine },
  ppf:         { duration: 36, key: 'econ-ppf', Comp: SceneProductionFrontier },
  supplyShift: { duration: 30, key: 'econ-supply-shift', Comp: SceneSupplyShift },
  bothShift:   { duration: 44, key: 'econ-both-shift', Comp: SceneBothShift },
  priceControls: { duration: 38, key: 'econ-price-controls', Comp: ScenerPriceControls },
  adShock:     { duration: 43, key: 'econ-ad-shock', Comp: SceneAdShock, calm: true },
  asShock:     { duration: 41, key: 'econ-as-shock', Comp: SceneAsShock, calm: true },
  fiscalPolicy: { duration: 40, key: 'econ-fiscal-policy', Comp: SceneFiscal, calm: true },
  monetaryPolicy: { duration: 42, key: 'econ-monetary-policy', Comp: SceneMonetary, calm: true },
  longRunAdjust: { duration: 42, key: 'econ-long-run-adjust', Comp: SceneLongRun, calm: true },
  moneyMarket: { duration: 43, key: 'econ-money-market', Comp: SceneMoneyMarket, calm: true },
  phillips: { duration: 42, key: 'econ-phillips', Comp: ScenePhillips, calm: true },
  tariff: { duration: 46, key: 'econ-tariff', Comp: SceneTariff, calm: true },
  exchangeRates: { duration: 46, key: 'econ-exchange-rates', Comp: SceneExchange, calm: true },
  gainsFromTrade: { duration: 43, key: 'econ-gains-from-trade', Comp: SceneGains, calm: true },
  oppCost: { duration: 40, key: 'econ-opp-cost', Comp: SceneOppCost, calm: true },
  nominalReal: { duration: 42, key: 'econ-nominal-real', Comp: SceneNominalReal, calm: true },
  rule70: { duration: 38, key: 'econ-rule70', Comp: SceneRule70, calm: true },
  businessCycle: { duration: 38, key: 'econ-business-cycle', Comp: SceneCycle, calm: true },
  consumption: { duration: 42, key: 'econ-consumption', Comp: SceneConsumption, calm: true },
  investment: { duration: 38, key: 'econ-investment', Comp: SceneInvestment, calm: true },
  multiplier: { duration: 43, key: 'econ-multiplier', Comp: SceneMultiplier, calm: true },
  circularFlow: { duration: 41, key: 'econ-circular-flow', Comp: SceneCircular, calm: true },
  surplus: { duration: 43, key: 'econ-surplus', Comp: SceneSurplus, calm: true },
  negExternality: { duration: 43, key: 'econ-neg-externality', Comp: SceneNegExt, calm: true },
  posExternality: { duration: 43, key: 'econ-pos-externality', Comp: ScenePosExt, calm: true },
  elasticRevenue: { duration: 43, key: 'econ-elastic-revenue', Comp: SceneElasticRevenue, calm: true },
  supplyTime: { duration: 38, key: 'econ-supply-time', Comp: SceneSupplyTime, calm: true },
  marginalUtility: { duration: 38, key: 'econ-marginal-utility', Comp: SceneUtility, calm: true },
  utilityRule: { duration: 46, key: 'econ-utility-rule', Comp: SceneUtilityRule, calm: true },
  diminishingReturns: { duration: 38, key: 'econ-diminishing-returns', Comp: SceneReturns, calm: true },
  costCurves: { duration: 44, key: 'econ-cost-curves', Comp: SceneCosts, calm: true },
  economiesScale: { duration: 39, key: 'econ-economies-scale', Comp: SceneScale, calm: true },
  competitiveFirm: { duration: 42, key: 'econ-competitive-firm', Comp: SceneCompFirm, calm: true },
  competitionLongRun: { duration: 39, key: 'econ-competition-long-run', Comp: SceneCompLong, calm: true },
  monopoly: { duration: 43, key: 'econ-monopoly', Comp: SceneMonopoly, calm: true },
  naturalMonopoly: { duration: 38, key: 'econ-natural-monopoly', Comp: SceneNatural, calm: true },
  monopolisticCompetition: { duration: 39, key: 'econ-monopolistic-competition', Comp: SceneMonoComp, calm: true },
  prisonersDilemma: { duration: 40, key: 'econ-prisoners-dilemma', Comp: ScenePrisoner, calm: true },
  kinkedDemand: { duration: 41, key: 'econ-kinked-demand', Comp: SceneKinked, calm: true },
  hiringRule: { duration: 44, key: 'econ-hiring-rule', Comp: SceneHiring, calm: true },
  monopsony: { duration: 41, key: 'econ-monopsony', Comp: SceneMonopsony, calm: true },
  lorenz: { duration: 43, key: 'econ-lorenz', Comp: SceneLorenz, calm: true },
};

function EconScene(props) {
  const s = SCENES[props.scene] || SCENES.demandShift;
  return (
    <MiniStage width={1400} height={1000} duration={s.duration} persistKey={s.key} calm={s.calm}>
      {React.createElement(s.Comp, { tweaks: props })}
    </MiniStage>
  );
}

window.EconScene = EconScene;
window.EconKit = { SCENES, COL, FX, FY, PL, PR, PB, PT, PW, PH };
