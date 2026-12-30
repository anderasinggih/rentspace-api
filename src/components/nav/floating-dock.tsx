"use client";

import { LiquiGlass } from "@liqui-design/glass";
import type { LucideIcon } from "lucide-react";
import { LayoutGrid } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IosSpinner } from "@/components/ui/ios-spinner";
import { hapticMedium, hapticTap } from "@/lib/haptics";
import { createSpring, createSpringLoop, lerp, snapSpring } from "@/lib/spring";

export interface DockPrimaryTab {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface DockSlot {
  key: string;
  href?: string;
  isMenu?: boolean;
  label: string;
  Icon: LucideIcon;
}

interface FloatingDockProps {
  tabs: DockPrimaryTab[];
  pathname: string;
  pendingHref: string | null;
  isSecondaryActive: boolean;
  hidden?: boolean;
  onNavigate: (href: string) => void;
  onOpenMenu: () => void;
}

const TRACK_PAD = 5;
const BAR_H = 60;
const PRESS_SCALE = 1.18;
const STRETCH_SPEED = 1100;
const STRETCH_MAX = 0.2;
const REST_FILL = 0.85;
const PRESS_FILL = 0.24;

const GRID_COLS_BY_COUNT: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
  6: "grid-cols-6",
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rubberBand(val: number, min: number, max: number): number {
  if (val < min) {
    return min - Math.min(10, (min - val) * 0.24);
  }
  if (val > max) {
    return max + Math.min(10, (val - max) * 0.24);
  }
  return val;
}

export function FloatingDock({
  tabs,
  pathname,
  pendingHref,
  isSecondaryActive,
  hidden = false,
  onNavigate,
  onOpenMenu,
}: FloatingDockProps) {
  const items: DockSlot[] = useMemo(
    () => [
      ...tabs.map((tab) => ({
        key: tab.href,
        href: tab.href,
        label: tab.label,
        Icon: tab.icon,
      })),
      {
        key: "__menu__",
        isMenu: true,
        label: "Menu",
        Icon: LayoutGrid,
      },
    ],
    [tabs]
  );

  const activeIdx = useMemo(() => {
    const primaryIdx = items.findIndex(
      (item) => item.href && pathname.startsWith(item.href)
    );
    if (primaryIdx >= 0) {
      return primaryIdx;
    }
    if (isSecondaryActive) {
      return items.length - 1;
    }
    return -1;
  }, [items, pathname, isSecondaryActive]);

  const navRef = useRef<HTMLDivElement>(null);
  const pillElRef = useRef<HTMLSpanElement>(null);
  const [trackW, setTrackW] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(-1);
  const [bounceIdx, setBounceIdx] = useState(-1);

  const holdTimerRef = useRef<number | undefined>(undefined);
  const bounceTimerRef = useRef<number | undefined>(undefined);

  const engineRef = useRef({
    x: createSpring(520, 40, 0, 0.05),
    press: createSpring(900, 46, 0, 0.002),
    visible: createSpring(900, 46, 0, 0.002),
    stretch: createSpring(520, 44, 0, 0.001),
    placed: false,
  });

  const paint = useCallback(() => {
    const el = pillElRef.current;
    const eng = engineRef.current;
    if (!el || !eng) {
      return;
    }
    const { x, press, visible, stretch } = eng;
    stretch.target = Math.min(Math.abs(x.velocity) / STRETCH_SPEED, STRETCH_MAX);

    const s = Math.max(0, stretch.value);
    const p = clamp(press.value, 0, 1.15);
    const swell = lerp(1, PRESS_SCALE, p);
    const sx = (1 + s) * swell;
    const sy = (1 - s * 0.45) * swell;
    const fill = clamp(lerp(REST_FILL, PRESS_FILL, p), 0, 1);
    const rimAlpha = clamp(lerp(0.18, 0.56, p), 0, 0.7);
    const liftAlpha = clamp(lerp(0.08, 0.34, p), 0, 0.5);
    const hiAlpha = clamp(p, 0, 1) * 75;

    el.style.setProperty("--rp-pill-x", `${x.value}px`);
    el.style.setProperty("--rp-pill-sx", `${sx}`);
    el.style.setProperty("--rp-pill-sy", `${sy}`);
    el.style.setProperty("--rp-pill-op", `${clamp(visible.value, 0, 1)}`);
    el.style.setProperty("--rp-pill-fill", `${Math.round(fill * 100)}%`);
    el.style.setProperty("--rp-pill-rim", `${Math.round(rimAlpha * 100)}%`);
    el.style.setProperty("--rp-pill-lift", liftAlpha.toFixed(2));
    el.style.setProperty("--rp-pill-hi", `${Math.round(hiAlpha)}%`);
    el.dataset.lifted = p > 0.08 ? "true" : "false";
  }, []);

  const paintRef = useRef(paint);
  useEffect(() => {
    paintRef.current = paint;
  }, [paint]);

  const loopRef = useRef<ReturnType<typeof createSpringLoop> | null>(null);
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) {
      return;
    }
    const springLoop = createSpringLoop(
      [eng.x, eng.press, eng.visible, eng.stretch],
      () => paintRef.current()
    );
    loopRef.current = springLoop;
    return () => {
      window.clearTimeout(holdTimerRef.current);
      window.clearTimeout(bounceTimerRef.current);
      springLoop.stop();
      loopRef.current = null;
    };
  }, []);

  const pointerState = useRef<{
    id: number;
    startX: number;
    lastX: number;
    rectLeft: number;
    slotW: number;
    innerW: number;
    scrubbing: boolean;
    hoverIdx: number;
    downIdx: number;
  } | null>(null);

  useEffect(() => {
    const el = navRef.current;
    if (!el) {
      return;
    }
    const measure = () => setTrackW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hidden]);

  const innerW = Math.max(0, trackW - TRACK_PAD * 2);
  const slotW = items.length > 0 ? innerW / items.length : 0;

  useEffect(() => {
    const el = pillElRef.current;
    if (el && slotW > 0) {
      el.style.setProperty("--rp-pill-w", `${slotW}px`);
    }
  }, [slotW]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || slotW <= 0 || scrubbing) {
      return;
    }
    if (activeIdx < 0) {
      eng.visible.target = 0;
      loopRef.current?.kick();
      return;
    }
    const targetX = activeIdx * slotW;
    if (!eng.placed) {
      eng.placed = true;
      snapSpring(eng.x, targetX);
      snapSpring(eng.visible, 1);
      paint();
      return;
    }
    eng.x.target = targetX;
    eng.visible.target = 1;
    loopRef.current?.kick();
  }, [activeIdx, slotW, scrubbing, paint]);

  const triggerBounce = (idx: number) => {
    setBounceIdx(idx);
    window.clearTimeout(bounceTimerRef.current);
    bounceTimerRef.current = window.setTimeout(() => setBounceIdx(-1), 260);
  };

  const commitSlot = (idx: number) => {
    const target = items[idx];
    if (!target) {
      return;
    }
    triggerBounce(idx);
    if (target.isMenu) {
      onOpenMenu();
      return;
    }
    if (target.href && !pathname.startsWith(target.href)) {
      onNavigate(target.href);
    }
  };

  const enterScrub = (clientX: number) => {
    const st = pointerState.current;
    const eng = engineRef.current;
    if (!st || st.scrubbing || !eng) {
      return;
    }
    st.scrubbing = true;
    try {
      navRef.current?.setPointerCapture(st.id);
    } catch {
      void 0;
    }
    hapticMedium();
    const relX = clientX - st.rectLeft - TRACK_PAD;
    const idx = clamp(Math.floor(relX / st.slotW), 0, items.length - 1);
    st.hoverIdx = idx;
    const maxOffset = st.innerW - st.slotW;
    eng.x.target = rubberBand(relX - st.slotW / 2, 0, maxOffset);
    eng.press.target = 1;
    eng.visible.target = 1;
    eng.placed = true;
    loopRef.current?.kick();
    setScrubbing(true);
    setHoverIdx(idx);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") {
      return;
    }
    const el = navRef.current;
    if (!el || items.length === 0) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const w = Math.max(1, rect.width - TRACK_PAD * 2);
    const sw = w / items.length;
    const relX = e.clientX - rect.left - TRACK_PAD;
    const downIdx = clamp(Math.floor(relX / sw), 0, items.length - 1);

    pointerState.current = {
      id: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      rectLeft: rect.left,
      slotW: sw,
      innerW: w,
      scrubbing: false,
      hoverIdx: downIdx,
      downIdx,
    };

    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      const cur = pointerState.current;
      if (cur) {
        enterScrub(cur.lastX);
      }
    }, 180);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerState.current;
    const eng = engineRef.current;
    if (!st || st.id !== e.pointerId || !eng) {
      return;
    }

    st.lastX = e.clientX;

    if (!st.scrubbing) {
      if (Math.abs(e.clientX - st.startX) >= 7) {
        window.clearTimeout(holdTimerRef.current);
        enterScrub(e.clientX);
      } else {
        return;
      }
    }

    const relX = e.clientX - st.rectLeft - TRACK_PAD;
    const maxOffset = st.innerW - st.slotW;
    const nextX = rubberBand(relX - st.slotW / 2, 0, maxOffset);
    const idx = clamp(Math.floor(relX / st.slotW), 0, items.length - 1);

    if (idx !== st.hoverIdx) {
      st.hoverIdx = idx;
      setHoverIdx(idx);
      hapticTap();
    }

    eng.x.target = nextX;
    loopRef.current?.kick();
  };

  const finishPointer = (
    e: React.PointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    const st = pointerState.current;
    const eng = engineRef.current;
    if (!st || st.id !== e.pointerId || !eng) {
      return;
    }
    window.clearTimeout(holdTimerRef.current);
    pointerState.current = null;

    try {
      navRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      void 0;
    }

    const wasScrub = st.scrubbing;
    const chosenIdx = wasScrub ? st.hoverIdx : st.downIdx;

    setScrubbing(false);
    setHoverIdx(-1);
    eng.press.target = 0;

    if (cancelled) {
      if (activeIdx >= 0 && slotW > 0) {
        eng.x.target = activeIdx * slotW;
      } else {
        eng.visible.target = 0;
      }
      loopRef.current?.kick();
      return;
    }

    const target = items[chosenIdx];
    if (!wasScrub) {
      hapticTap();
    }

    if (target && !target.isMenu && slotW > 0) {
      eng.x.target = chosenIdx * slotW;
      eng.visible.target = 1;
    } else if (activeIdx >= 0 && slotW > 0) {
      eng.x.target = activeIdx * slotW;
      eng.visible.target = 1;
    } else {
      eng.visible.target = 0;
    }
    loopRef.current?.kick();
    commitSlot(chosenIdx);
  };

  if (hidden) {
    return null;
  }

  const highlightedIdx = scrubbing ? hoverIdx : activeIdx;
  const gridColsClass = GRID_COLS_BY_COUNT[items.length] ?? "grid-cols-5";
  const pendingSecondary =
    Boolean(pendingHref) &&
    !tabs.some((tab) => tab.href === pendingHref);

  return (
    <div className="md:hidden fixed inset-x-0 z-40 rp-dock-bottom px-5 pointer-events-none print:hidden">
      <div
        data-scrubbing={scrubbing ? "true" : "false"}
        className="rp-dock-scale-wrap pointer-events-auto max-w-[366px] mx-auto"
      >
        <LiquiGlass
          ref={navRef}
          role="navigation"
          aria-label="Navigasi utama RentalPlus"
          radius={BAR_H / 2}
          corner="round"
          blur={0.2}
          frost={0.16}
          refraction={64}
          bezel={17}
          elevated
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
          className="h-[60px] select-none touch-none"
          contentClassName={`relative grid ${gridColsClass} items-center h-full p-[5px]`}
        >
          <span
            ref={pillElRef}
            aria-hidden="true"
            data-scrubbing={scrubbing ? "true" : "false"}
            className="rp-dock-pill"
          />

          {items.map((item, idx) => {
            const Icon = item.Icon;
            const active = highlightedIdx === idx;
            const isBouncing = bounceIdx === idx;
            const isLoading = item.isMenu
              ? pendingSecondary
              : pendingHref === item.href;

            return (
              <button
                key={item.key}
                type="button"
                aria-label={item.label}
                aria-current={!item.isMenu && activeIdx === idx ? "page" : undefined}
                data-active={active ? "true" : "false"}
                data-bouncing={isBouncing ? "true" : "false"}
                data-scrub-active={scrubbing && active ? "true" : "false"}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    hapticTap();
                    commitSlot(idx);
                  }
                }}
                className="rp-dock-btn relative z-10 flex flex-col items-center justify-center gap-0.5 h-[50px] rounded-full cursor-pointer focus:outline-none"
              >
                {isLoading ? (
                  <IosSpinner size="sm" label={`Membuka ${item.label}`} />
                ) : (
                  <Icon
                    size={19.5}
                    strokeWidth={active ? 2.15 : 1.85}
                  />
                )}
                <span
                  className={
                    active
                      ? "text-[10.5px] font-semibold leading-none tracking-[-0.01em] max-w-full truncate px-1"
                      : "text-[10.5px] font-medium leading-none tracking-[-0.01em] max-w-full truncate px-1"
                  }
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </LiquiGlass>
      </div>
    </div>
  );
}
