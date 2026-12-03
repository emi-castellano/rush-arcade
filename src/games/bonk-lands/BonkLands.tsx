import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AREAS, HOTBAR_SIZE, WEAPONS, weaponDamage, type WeaponId } from './config';
import { BonkEngine } from './engine';
import { Renderer } from './render';
import { drawWeaponIcon } from './art';
import { music, sfx } from './audio';
import styles from './BonkLands.module.css';

interface Props {
  onExit: () => void;
}

const JOY_RADIUS = 56;

function WeaponIcon({ id }: { id: WeaponId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawWeaponIcon(ref.current, id);
  }, [id]);
  return <canvas ref={ref} className={styles.icon} aria-hidden />;
}

export default function BonkLands({ onExit }: Props) {
  const [engine] = useState(() => new BonkEngine());
  const snap = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  if (import.meta.env.DEV) (window as unknown as { __bonk: BonkEngine }).__bonk = engine; // dev-only debug handle
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const [soundOff, setSoundOff] = useState(sfx.muted);
  const [musicOff, setMusicOff] = useState(music.muted);
  const [touch, setTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const [picked, setPicked] = useState<WeaponId | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [joy, setJoy] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const joyPointer = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const mouse = useRef<{ x: number; y: number; down: boolean }>({ x: 0, y: 0, down: false });

  // simulation + render loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    const renderer = new Renderer(canvas, engine);
    rendererRef.current = renderer;
    const fit = () => {
      const r = canvas.getBoundingClientRect();
      renderer.resize(r.width, r.height, window.devicePixelRatio || 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    const STEP = 1 / 60;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let mapT = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= STEP) {
        if (mouse.current.down) engine.aim = renderer.toWorld(mouse.current.x, mouse.current.y);
        engine.update(STEP);
        acc -= STEP;
      }
      renderer.draw(dt);
      mapT -= dt;
      if (mapT <= 0 && mapRef.current) {
        mapT = 0.1;
        renderer.drawMinimap(mapRef.current);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onHide = () => {
      if (document.hidden) {
        engine.save();
        if (engine.phase === 'play' && !engine.paused && !engine.inventory) engine.togglePause();
        music.stop();
      } else music.start();
      last = performance.now();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      engine.save();
      music.stop();
    };
  }, [engine]);

  // keyboard
  useEffect(() => {
    const GAME_KEYS = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'];
    const onDown = (e: KeyboardEvent) => {
      if (engine.phase === 'ready') return;
      if (GAME_KEYS.includes(e.code)) e.preventDefault();
      if (e.code === 'Space') engine.aim = null;
      if (!e.repeat) engine.keyDown(e.code);
    };
    const onUp = (e: KeyboardEvent) => engine.keyUp(e.code);
    const onBlur = () => {
      engine.clearInput();
      mouse.current.down = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [engine]);

  useEffect(() => {
    if (!snap.inventory) setPicked(null);
  }, [snap.inventory]);

  const local = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // Mouse attacks towards the cursor; a finger anywhere on the map becomes a floating joystick.
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    sfx.init();
    const p = local(e);
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      mouse.current = { ...p, down: true };
      engine.aim = rendererRef.current!.toWorld(p.x, p.y);
      engine.attackHeld = true;
    } else {
      setTouch(true);
      if (joyPointer.current !== null) return;
      joyPointer.current = e.pointerId;
      joyOrigin.current = p;
      setJoy({ ...p, dx: 0, dy: 0 });
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = local(e);
    if (e.pointerType === 'mouse') {
      mouse.current.x = p.x;
      mouse.current.y = p.y;
    } else if (e.pointerId === joyPointer.current) {
      let dx = p.x - joyOrigin.current.x;
      let dy = p.y - joyOrigin.current.y;
      const len = Math.hypot(dx, dy);
      if (len > JOY_RADIUS) {
        dx *= JOY_RADIUS / len;
        dy *= JOY_RADIUS / len;
      }
      engine.joy = { x: dx / JOY_RADIUS, y: dy / JOY_RADIUS };
      setJoy({ ...joyOrigin.current, dx, dy });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse') {
      mouse.current.down = false;
      engine.attackHeld = false;
    } else if (e.pointerId === joyPointer.current) {
      joyPointer.current = null;
      engine.joy = { x: 0, y: 0 };
      setJoy(null);
    }
  };

  // the joystick can't outlive a pause, bag or death screen
  useEffect(() => {
    if (snap.paused || snap.inventory || snap.phase !== 'play') {
      joyPointer.current = null;
      mouse.current.down = false;
      setJoy(null);
    }
  }, [snap.paused, snap.inventory, snap.phase]);

  const attackDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    sfx.init();
    e.currentTarget.setPointerCapture(e.pointerId);
    engine.aim = null;
    engine.attackHeld = true;
  };
  const attackUp = () => {
    engine.attackHeld = false;
  };

  const start = (resume: boolean) => {
    sfx.init();
    music.start();
    engine.start(resume);
  };

  const toggleSound = () => {
    sfx.init();
    sfx.setMuted(!soundOff);
    setSoundOff(!soundOff);
  };
  const toggleMusic = () => {
    sfx.init();
    music.setMuted(!musicOff);
    setMusicOff(!musicOff);
  };

  const hpPct = Math.max(0, Math.min(100, (snap.hp / snap.maxHp) * 100));
  const playing = snap.phase !== 'ready';
  const owned = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => snap.weapons[id]);
  const detail = picked ?? snap.hotbar[snap.active] ?? 'chicken';

  // Phones only fire `click` for the first finger, so in-game buttons react on press
  // to stay usable while the other thumb is walking. `detail === 0` is keyboard activation.
  const press = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button === 0) fn();
    },
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) fn();
    },
  });

  const slots = (onSlot: (i: number) => void, instant = false) =>
    Array.from({ length: HOTBAR_SIZE }, (_, i) => {
      const id = snap.hotbar[i];
      return (
        <button
          key={i}
          className={`${styles.slot} ${snap.active === i ? styles.slotOn : ''}`}
          {...(instant ? press(() => onSlot(i)) : { onClick: () => onSlot(i) })}
          aria-label={id ? `Slot ${i + 1}: ${WEAPONS[id].name}` : `Slot ${i + 1}: empty`}
        >
          <span className={styles.slotKey}>{i + 1}</span>
          {id && <WeaponIcon id={id} />}
          {id && <span className={styles.slotLv}>Lv{snap.weapons[id]}</span>}
        </button>
      );
    });

  return (
    <div className={styles.root} onContextMenu={(e) => e.preventDefault()}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
      />

      {playing && (
        <>
          <div className={styles.status}>
            <div className={styles.hpBar} role="meter" aria-label="Health" aria-valuenow={snap.hp} aria-valuemin={0} aria-valuemax={snap.maxHp}>
              <div className={styles.hpFill} style={{ width: `${hpPct}%` }} />
              <span>♥ {snap.hp} / {snap.maxHp}</span>
            </div>
            <div className={styles.stats}>
              <span className={styles.statDmg} title="Hit damage (strength + weapon)">⚔ {snap.attack}</span>
              <span className={styles.statRegen} title="Health regen per second">✚ {snap.regen.toFixed(1)}/s</span>
              <span title="Bosses beaten">♛ {snap.bossesDown}/{AREAS.length}</span>
            </div>
          </div>

          <div className={styles.corner}>
            <div className={styles.buttons}>
              <button onClick={() => engine.togglePause()} aria-label="Pause">❚❚</button>
              <button onClick={toggleSound} aria-label="Sound effects" aria-pressed={!soundOff} className={soundOff ? styles.off : ''}>SFX</button>
              <button onClick={toggleMusic} aria-label="Music" aria-pressed={!musicOff} className={musicOff ? styles.off : ''}>♫</button>
            </div>
            <div className={styles.mapWrap}>
              <canvas ref={mapRef} className={styles.minimap} aria-label="Mini-map" />
              <span>{AREAS[snap.area].name}</span>
            </div>
          </div>

          {snap.boss && (
            <div className={styles.bossBar}>
              <span>{snap.boss.name}</span>
              <div><div style={{ width: `${Math.max(0, (snap.boss.hp / snap.boss.maxHp) * 100)}%` }} /></div>
            </div>
          )}

          {snap.banner && (
            <div className={styles.banner} key={snap.banner.id}>
              <b>{snap.banner.title}</b>
              <span>{snap.banner.sub}</span>
            </div>
          )}

          <div className={styles.hotbar}>
            {slots((i) => {
              sfx.init();
              engine.select(i);
            }, true)}
            <button className={styles.bag} {...press(() => engine.toggleInventory())} aria-label="Inventory">
              🎒<small>I</small>
            </button>
          </div>

          {touch && snap.phase === 'play' && (
            <button
              className={styles.attack}
              onPointerDown={attackDown}
              onPointerUp={attackUp}
              onPointerCancel={attackUp}
              onLostPointerCapture={attackUp}
            >
              BONK
            </button>
          )}

          {joy && (
            <div className={styles.joy} style={{ left: joy.x, top: joy.y }}>
              <i style={{ transform: `translate(${joy.dx}px, ${joy.dy}px)` }} />
            </div>
          )}
        </>
      )}

      {snap.phase === 'ready' && (
        <div className={styles.overlay}>
          <div className={styles.card}>
            <h1>Bonk Lands</h1>
            <p>One weird little guy. Four lands. Chop, mine and bonk your way to the top.</p>
            <ul>
              <li><b>Tags</b> over trees, rocks and warriors show exactly what you get.</li>
              <li><b>★ Special warriors</b> hand out new weapons or upgrade yours.</li>
              <li><b>Beat the boss</b> of a land to open the next gate.</li>
              <li>
                {touch
                  ? <><b>Drag</b> to walk · hold <b>BONK</b> to attack · tap the hot bar to switch.</>
                  : <><b>WASD</b> move · <b>click</b> or <b>Space</b> attack · <b>1–5</b> / <b>Q E</b> switch · <b>I</b> bag · <b>Esc</b> pause</>}
              </li>
            </ul>
            <div className={styles.actions}>
              {snap.hasSave && <button className={styles.cta} onClick={() => start(true)}>Continue</button>}
              <button
                className={snap.hasSave ? styles.alt : styles.cta}
                onClick={() => (snap.hasSave && !confirmNew ? setConfirmNew(true) : start(false))}
              >
                {!snap.hasSave ? 'Start bonking' : confirmNew ? 'Erase save & restart?' : 'New game'}
              </button>
              <button className={styles.alt} onClick={onExit}>Arcade</button>
            </div>
          </div>
        </div>
      )}

      {snap.paused && (
        <div className={styles.overlay}>
          <div className={styles.card}>
            <h1>Paused</h1>
            <p>Your stats, weapons and unlocked lands are saved on this device.</p>
            <div className={styles.actions}>
              <button className={styles.cta} onClick={() => engine.togglePause()}>Resume</button>
              <button className={styles.alt} onClick={onExit}>Quit to arcade</button>
            </div>
          </div>
        </div>
      )}

      {snap.inventory && (
        <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && engine.toggleInventory()}>
          <div className={`${styles.card} ${styles.wide}`}>
            <h2>Inventory</h2>
            <div className={styles.statsRow}>
              <span>Max HP <b>{snap.maxHp}</b></span>
              <span>Strength <b>{snap.damage}</b></span>
              <span>Regen <b>{snap.regen.toFixed(1)}/s</b></span>
            </div>
            <div className={styles.grid}>
              {owned.map((id) => (
                <button key={id} className={`${styles.item} ${picked === id ? styles.itemOn : ''}`} onClick={() => setPicked(picked === id ? null : id)}>
                  <WeaponIcon id={id} />
                  <span>{WEAPONS[id].name}</span>
                  <small>Lv {snap.weapons[id]}{snap.hotbar.includes(id) ? ` · slot ${snap.hotbar.indexOf(id) + 1}` : ''}</small>
                </button>
              ))}
              {Array.from({ length: Object.keys(WEAPONS).length - owned.length }, (_, i) => (
                <div key={i} className={`${styles.item} ${styles.unknown}`}>?</div>
              ))}
            </div>
            <p className={styles.detail}>
              <b>{WEAPONS[detail].name}</b> — {WEAPONS[detail].blurb} Weapon damage {weaponDamage(detail, snap.weapons[detail] ?? 1)}, every {WEAPONS[detail].cooldown}s.
            </p>
            <p className={styles.hint}>{picked ? 'Now tap a hot bar slot to put it there.' : 'Pick a weapon, then a slot. Tap a filled slot to empty it.'}</p>
            <div className={styles.slotRow}>
              {slots((i) => {
                if (picked) {
                  engine.assign(i, picked);
                  setPicked(null);
                } else engine.clearSlot(i);
              })}
            </div>
            <button className={styles.cta} onClick={() => engine.toggleInventory()}>Back to bonking</button>
          </div>
        </div>
      )}

      {snap.phase === 'dead' && (
        <div className={styles.deathVeil}>
          <b>YOU GOT BONKED</b>
          <span>Back to the starting point…</span>
        </div>
      )}

      {snap.phase === 'victory' && (
        <div className={styles.overlay}>
          <div className={styles.card}>
            <h1>Champion!</h1>
            <p>All four bosses are bonked. The lands are yours.</p>
            <div className={styles.actions}>
              <button className={styles.cta} onClick={() => engine.continueAfterVictory()}>Keep exploring</button>
              <button className={styles.alt} onClick={onExit}>Arcade</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
