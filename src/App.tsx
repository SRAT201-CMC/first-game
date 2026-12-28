import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  MessageSquare,
  RotateCcw,
  Shield,
  Sword,
  Volume2,
  VolumeX,
  Wind,
  Award,
  Hand,
} from 'lucide-react';
import { MoroccanGameEngine } from './game/engine';
import { HudSnapshot } from './game/types';

const INITIAL_SNAPSHOT: HudSnapshot = {
  phase: 'title',
  mission: 1,
  missionTitle: 'اكتشاف القصة',
  missionObjective: 'التقط الوثيقة الوطنية من الساحة',
  cratesCollected: 0,
  totalCrates: 3,
  patrolDefeated: 0,
  patrolTotal: 3,
  playerHp: 100,
  playerMaxHp: 100,
  bossActive: false,
  bossName: 'الجنرال لوران',
  bossHp: 200,
  bossMaxHp: 200,
  interactPrompt: null,
  interactAvailable: false,
  attackCooldownRatio: 0,
  dashCooldownRatio: 0,
  targetAngleDeg: null,
  targetDistance: null,
  muted: false,
  dialogue: null,
  bannerText: null,
  labels: [],
  stats: { elapsedSec: 0, hitsLanded: 0, cratesCollected: 0 },
  passwordLearned: false,
  damageFlash: 0,
  webglError: false,
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MoroccanGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_SNAPSHOT);

  // Virtual joystick visual state (refs for pointer tracking so multi-touch never conflicts)
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  // Camera drag pointer tracking
  const camPointerId = useRef<number | null>(null);
  const camLastPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new MoroccanGameEngine(el, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // --- Joystick handlers ---
  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy, active: true });
    engineRef.current?.setJoystick(dx / maxR, dy / maxR);
  };

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0, active: false });
    engineRef.current?.setJoystick(0, 0);
  };

  // --- Camera swipe-drag handlers ---
  const onCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'playing' && hud.phase !== 'dialogue') return;
    if (camPointerId.current !== null) return;
    camPointerId.current = e.pointerId;
    camLastPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerId.current) return;
    const dx = e.clientX - camLastPos.current.x;
    const dy = e.clientY - camLastPos.current.y;
    camLastPos.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.rotateCamera(dx, dy);
  };

  const onCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerId.current) return;
    camPointerId.current = null;
  };

  const playerHpPct = Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100));
  const bossHpPct = Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100));

  const accentBorderMap = {
    gold: 'border-[#e5a93c]',
    emerald: 'border-[#2d8a68]',
    crimson: 'border-[#c23b2b]',
    indigo: 'border-[#4a8fd4]',
  };

  const accentTextMap = {
    gold: 'text-[#f2c66d]',
    emerald: 'text-[#5cd6a6]',
    crimson: 'text-[#f06e5d]',
    indigo: 'text-[#7dbcf5]',
  };

  return (
    <div dir="rtl" className="relative h-screen w-screen overflow-hidden bg-[#1e150e] text-[#faf3e6]">
      {/* Isolated WebGL canvas container (never torn down by React state changes) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Camera touch-drag surface during gameplay */}
      {(hud.phase === 'playing' || hud.phase === 'dialogue') && (
        <div
          className="absolute inset-0 z-10 touch-none"
          onPointerDown={onCamDown}
          onPointerMove={onCamMove}
          onPointerUp={onCamUp}
          onPointerCancel={onCamUp}
        />
      )}

      {/* Subtle damage vignette flash */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            background: `radial-gradient(circle, transparent 48%, rgba(194, 59, 43, ${hud.damageFlash * 0.55}) 100%)`,
          }}
        />
      )}

      {/* WebGL unavailable fallback */}
      {hud.webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#1e150e] p-6 text-center">
          <div className="hud-surface-strong max-w-sm rounded-2xl p-6">
            <h1 className="font-display mb-2 text-2xl font-bold text-[#f2c66d]">تعذّر تشغيل الرسوميات ثلاثية الأبعاد</h1>
            <p className="text-sm text-[#e8dcc8]">يرجى فتح اللعبة في متصفح هاتف حديث يدعم WebGL مثل Chrome أو Safari.</p>
          </div>
        </div>
      )}

      {/* Projected 3D world labels (Leaders, Darija speech bubbles, enemies, collectibles) */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
          {hud.labels.map((lbl) => {
            if (!lbl.visible) return null;
            if (lbl.kind === 'speech') {
              return (
                <div
                  key={lbl.id}
                  className="absolute -translate-x-1/2 -translate-y-full rounded-xl bg-[#faf3e6] px-3 py-1.5 text-xs font-bold text-[#241811] shadow-md"
                  style={{ left: lbl.x, top: lbl.y, maxWidth: '185px', textAlign: 'center' }}
                >
                  {lbl.text}
                  <div className="mx-auto mt-0.5 h-2 w-2 -mb-2.5 rotate-45 bg-[#faf3e6]" />
                </div>
              );
            }
            if (lbl.kind === 'leader') {
              return (
                <div
                  key={lbl.id}
                  className="absolute -translate-x-1/2 -translate-y-full text-center"
                  style={{ left: lbl.x, top: lbl.y }}
                >
                  <div
                    className={`rounded-lg px-2.5 py-0.5 text-xs font-bold whitespace-nowrap shadow ${
                      lbl.isCurrentTarget
                        ? 'bg-[#e5a93c] text-[#1c130d]'
                        : 'bg-[#1c130d]/85 text-[#faf3e6] border border-[#e5a93c]/50'
                    }`}
                  >
                    {lbl.text}
                  </div>
                  {lbl.subtext && (
                    <div className="mt-0.5 text-[10px] font-medium text-[#f5e3be] drop-shadow">
                      {lbl.subtext}
                    </div>
                  )}
                </div>
              );
            }
            if (lbl.kind === 'enemy') {
              return (
                <div
                  key={lbl.id}
                  className="absolute -translate-x-1/2 -translate-y-full"
                  style={{ left: lbl.x, top: lbl.y }}
                >
                  <div className="h-1.5 w-12 overflow-hidden rounded-full bg-black/70 border border-white/20">
                    <div
                      className="h-full bg-[#d94534] transition-all duration-100"
                      style={{ width: `${Math.max(0, (lbl.hpRatio ?? 0) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            }
            if (lbl.kind === 'item') {
              return (
                <div
                  key={lbl.id}
                  className="absolute -translate-x-1/2 -translate-y-full rounded-lg bg-[#e5a93c] px-2 py-0.5 text-[11px] font-bold text-[#1c130d] whitespace-nowrap shadow"
                  style={{ left: lbl.x, top: lbl.y }}
                >
                  {lbl.text}
                </div>
              );
            }
            return null;
          })}
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {(hud.phase === 'playing' || hud.phase === 'dialogue') && (
        <>
          {/* Top Bar: Health + Mission Counter + Mute */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 safe-top safe-sides flex items-start justify-between gap-2">
            {/* Right side (RTL start): Marwan Health & Password reminder */}
            <div className="hud-surface pointer-events-auto min-w-[146px] max-w-[44vw] rounded-xl px-3 py-2">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs font-bold">
                <span className="flex items-center gap-1 text-[#faf3e6]">
                  <Shield className="h-3.5 w-3.5 text-[#3dc48b]" />
                  مروان
                </span>
                <span className="tabular-nums text-[#d9c9ad]">
                  {hud.playerHp}/{hud.playerMaxHp}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/55">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${playerHpPct}%`,
                    backgroundColor: playerHpPct > 35 ? '#2d8a68' : '#c23b2b',
                  }}
                />
              </div>
              {hud.passwordLearned && (
                <div className="mt-1 truncate text-[11px] text-[#f2c66d]">
                  كلمة السر: الفجر قريب
                </div>
              )}
            </div>

            {/* Center: Mission Counter & Objective */}
            <div className="hud-surface hidden sm:flex flex-col items-center rounded-xl px-4 py-2 text-center max-w-[340px]">
              <div className="text-[11px] text-[#e5a93c] font-semibold">
                المهمة <span className="tabular-nums">{hud.mission}/5</span> · {hud.missionTitle}
              </div>
              <div className="mt-0.5 text-xs font-bold text-[#faf3e6]">{hud.missionObjective}</div>
            </div>

            {/* Left side (RTL end): Compass target + Mute button */}
            <div className="pointer-events-auto flex items-center gap-2 shrink-0">
              {hud.targetAngleDeg !== null && hud.targetDistance !== null && (
                <div className="hud-surface flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs">
                  <div
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e5a93c]/20 text-[#f2c66d]"
                    style={{ transform: `rotate(${hud.targetAngleDeg}deg)` }}
                  >
                    <Compass className="h-4 w-4" />
                  </div>
                  <span className="tabular-nums font-bold text-[#faf3e6]">{hud.targetDistance}م</span>
                </div>
              )}

              <button
                type="button"
                aria-label={hud.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
                onClick={() => engineRef.current?.toggleMute()}
                className="hud-surface flex h-10 w-10 items-center justify-center rounded-xl text-[#f2c66d] active:scale-95 transition-transform"
              >
                {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Mobile compact mission objective strip below top bar */}
          <div className="pointer-events-none absolute top-[72px] left-0 right-0 z-20 flex justify-center sm:hidden px-3">
            <div className="hud-surface rounded-lg px-3 py-1 text-center text-xs max-w-[92vw]">
              <span className="font-bold text-[#f2c66d]">
                مهمة <span className="tabular-nums">{hud.mission}/5</span>
              </span>
              <span className="mx-1.5 text-[#a89578]">·</span>
              <span className="font-medium text-[#faf3e6]">{hud.missionObjective}</span>
            </div>
          </div>

          {/* General Laurent Boss Health Bar */}
          {hud.bossActive && (
            <div className="pointer-events-none absolute top-[106px] sm:top-[78px] left-1/2 z-20 w-[min(420px,86vw)] -translate-x-1/2">
              <div className="hud-surface-strong rounded-xl px-4 py-2 border-[#c23b2b]/80">
                <div className="mb-1 flex items-center justify-between text-xs font-bold">
                  <span className="text-[#f07665]">{hud.bossName}</span>
                  <span className="tabular-nums text-[#e8d9c0]">
                    {hud.bossHp}/{hud.bossMaxHp}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-black/65">
                  <div
                    className="h-full rounded-full bg-[#c23b2b] transition-all duration-150"
                    style={{ width: `${bossHpPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Mission Transition Banner */}
          {hud.bannerText && hud.phase === 'playing' && (
            <div className="pointer-events-none absolute top-[152px] sm:top-[132px] left-1/2 z-20 -translate-x-1/2 w-[min(460px,90vw)] text-center">
              <div className="hud-surface-strong rounded-xl px-4 py-2 text-sm font-bold text-[#f2c66d] shadow-lg">
                {hud.bannerText}
              </div>
            </div>
          )}

          {/* Touch Controls (Bottom-Left Joystick + Bottom-Right Action Buttons) */}
          {hud.phase === 'playing' && (
            <div
              dir="ltr"
              className="pointer-events-none absolute bottom-0 left-0 right-0 z-25 safe-bottom safe-sides flex items-end justify-between"
            >
              {/* Virtual Joystick (Bottom-Left) */}
              <div
                ref={joyBaseRef}
                onPointerDown={onJoyDown}
                onPointerMove={onJoyMove}
                onPointerUp={onJoyUp}
                onPointerCancel={onJoyUp}
                className="pointer-events-auto relative flex h-32 w-32 touch-none items-center justify-center rounded-full border-2 border-[#e5a93c]/45 bg-[#1a120c]/55"
              >
                <div className="absolute inset-3 rounded-full border border-[#e5a93c]/20" />
                <div
                  className="h-14 w-14 rounded-full border-2 border-[#f2c66d] bg-[#e5a93c]/80 shadow-lg transition-transform duration-75"
                  style={{
                    transform: `translate(${joyKnob.x}px, ${joyKnob.y}px) scale(${joyKnob.active ? 1.06 : 1})`,
                  }}
                />
              </div>

              {/* Action Buttons (Bottom-Right) */}
              <div className="pointer-events-auto relative flex flex-col items-end gap-3">
                {/* Context Interact button (always visible, lights up near NPC/item) */}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    engineRef.current?.triggerInteract();
                  }}
                  className={`flex h-14 items-center gap-2 rounded-full px-4 font-bold text-sm shadow-lg active:scale-95 transition-transform whitespace-nowrap ${
                    hud.interactAvailable
                      ? 'bg-[#e5a93c] text-[#1c130d] border-2 border-[#fff2cf]'
                      : 'hud-surface text-[#b5a387] opacity-65'
                  }`}
                >
                  <Hand className="h-5 w-5" />
                  <span>{hud.interactPrompt ?? 'تفاعل'}</span>
                </button>

                <div className="flex items-end gap-3">
                  {/* Dash Button */}
                  <button
                    type="button"
                    aria-label="اندفاع"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      engineRef.current?.triggerDash();
                    }}
                    className="relative flex h-16 w-16 flex-col items-center justify-center overflow-hidden rounded-full border-2 border-[#5cd6a6]/80 bg-[#1a332a]/90 text-[#faf3e6] shadow-lg active:scale-95 transition-transform"
                  >
                    {hud.dashCooldownRatio > 0 && (
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-black/55"
                        style={{ height: `${hud.dashCooldownRatio * 100}%` }}
                      />
                    )}
                    <Wind className="relative z-10 h-6 w-6 text-[#5cd6a6]" />
                    <span className="relative z-10 text-[10px] font-bold">اندفاع</span>
                  </button>

                  {/* Attack Button */}
                  <button
                    type="button"
                    aria-label="هجوم"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      engineRef.current?.triggerAttack();
                    }}
                    className="relative flex h-20 w-20 flex-col items-center justify-center overflow-hidden rounded-full border-2 border-[#f2c66d] bg-[#a33022]/92 text-[#faf3e6] shadow-xl active:scale-95 transition-transform"
                  >
                    {hud.attackCooldownRatio > 0 && (
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-black/55"
                        style={{ height: `${hud.attackCooldownRatio * 100}%` }}
                      />
                    )}
                    <Sword className="relative z-10 h-7 w-7 text-[#fff0cc]" />
                    <span className="relative z-10 text-xs font-bold">هجوم</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* DARIJA DIALOGUE MODAL */}
      {hud.phase === 'dialogue' && hud.dialogue && (
        <div
          className="absolute inset-x-0 bottom-0 z-30 safe-bottom safe-sides flex justify-center"
          onPointerDown={() => engineRef.current?.advanceDialogue()}
        >
          <div
            className={`hud-surface-strong w-full max-w-xl rounded-2xl border-2 p-5 shadow-2xl ${
              accentBorderMap[hud.dialogue.accent]
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className={`h-5 w-5 ${accentTextMap[hud.dialogue.accent]}`} />
                <span className={`font-display text-lg font-extrabold ${accentTextMap[hud.dialogue.accent]}`}>
                  {hud.dialogue.speaker}
                </span>
                {hud.dialogue.role && (
                  <span className="text-xs text-[#cbb899]">· {hud.dialogue.role}</span>
                )}
              </div>
              {hud.dialogue.totalSteps > 1 && (
                <span className="tabular-nums text-xs text-[#cbb899]">
                  {hud.dialogue.stepIndex + 1}/{hud.dialogue.totalSteps}
                </span>
              )}
            </div>

            <p className="mb-4 text-base font-medium leading-relaxed text-[#faf3e6]">
              {hud.dialogue.text}
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engineRef.current?.advanceDialogue();
                }}
                className="rounded-xl bg-[#e5a93c] px-5 py-2.5 text-sm font-bold text-[#1c130d] active:scale-95 transition-transform whitespace-nowrap"
              >
                {hud.dialogue.stepIndex + 1 < hud.dialogue.totalSteps ? 'التالي' : 'متابعة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* START SCREEN (Over live sunlit orbiting Moroccan medina) */}
      {hud.phase === 'title' && (
        <div
          className="absolute inset-0 z-30 flex flex-col items-center justify-between p-6 text-center"
          style={{
            background: 'linear-gradient(180deg, rgba(22,14,8,0.52) 0%, rgba(22,14,8,0.18) 45%, rgba(22,14,8,0.78) 100%)',
          }}
        >
          <div className="safe-top flex w-full justify-end">
            <button
              type="button"
              aria-label={hud.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              onClick={() => engineRef.current?.toggleMute()}
              className="hud-surface flex h-11 w-11 items-center justify-center rounded-xl text-[#f2c66d]"
            >
              {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          <div className="max-w-lg safe-bottom">
            <div className="mb-2 text-xs font-semibold tracking-wide text-[#f2c66d]">
              مغامرة ثلاثية الأبعاد · المغرب ما قبل الاستقلال
            </div>
            <h1 className="font-display mb-3 text-4xl sm:text-5xl font-extrabold text-[#faf3e6] drop-shadow-lg">
              درب المقاومة
            </h1>
            <p className="mb-7 text-sm sm:text-base text-[#f0e3cb] leading-relaxed">
              رافق مروان في أزقة الحي المغربي القديم، تواصل مع قادة المقاومة، وواجه الجنرال لوران لتحرير الساحة.
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="font-display rounded-2xl bg-[#c23b2b] px-10 py-3.5 text-lg font-extrabold text-[#faf3e6] border-2 border-[#f2c66d] shadow-2xl active:scale-95 transition-transform whitespace-nowrap"
            >
              ابدأ اللعب
            </button>
            <div className="mt-4 text-xs text-[#e8d5b3]">
              عصا يسار للحركة · اسحب الشاشة لتدوير الكاميرا · أزرار يمين للهجوم والاندفاع
            </div>
          </div>
        </div>
      )}

      {/* VICTORY SCREEN */}
      {hud.phase === 'victory' && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(18, 12, 8, 0.78)' }}
        >
          <div className="hud-surface-strong w-full max-w-md rounded-2xl border-2 border-[#e5a93c] p-7 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-[#2d8a68]/25 text-[#5cd6a6]">
              <Award className="h-9 w-9" />
            </div>
            <h2 className="font-display mb-2 text-3xl font-extrabold text-[#f2c66d]">
              انتصر الحي!
            </h2>
            <p className="mb-6 text-sm text-[#e8dcc8] leading-relaxed">
              هزمتِ الجنرال لوران وفتحتِ الممر للحومة. الحاج إدريس وسي المهدي وسي علال كيحيّيو شجاعتك أ مروان!
            </p>
            <div className="mb-6 grid grid-cols-3 gap-2 border-y border-[#e5a93c]/25 py-3 text-center">
              <div>
                <div className="text-[11px] text-[#cbb899]">الزمن</div>
                <div className="tabular-nums text-base font-bold text-[#faf3e6]">
                  {formatTime(hud.stats.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#cbb899]">الضربات</div>
                <div className="tabular-nums text-base font-bold text-[#faf3e6]">
                  {hud.stats.hitsLanded}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#cbb899]">الصناديق</div>
                <div className="tabular-nums text-base font-bold text-[#faf3e6]">
                  {hud.stats.cratesCollected}/3
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="font-display inline-flex items-center gap-2 rounded-xl bg-[#e5a93c] px-8 py-3 text-base font-extrabold text-[#1c130d] active:scale-95 transition-transform whitespace-nowrap"
            >
              <RotateCcw className="h-5 w-5" />
              إعادة اللعب
            </button>
          </div>
        </div>
      )}

      {/* DEFEAT SCREEN */}
      {hud.phase === 'defeat' && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(18, 12, 8, 0.8)' }}
        >
          <div className="hud-surface-strong w-full max-w-md rounded-2xl border-2 border-[#c23b2b] p-7 text-center shadow-2xl">
            <h2 className="font-display mb-2 text-3xl font-extrabold text-[#f06e5d]">
              سقط مروان!
            </h2>
            <p className="mb-6 text-sm text-[#e8dcc8]">
              استفد من زر الاندفاع لتفادي ضربات الجنود وصدمة الجنرال لوران، ثم حاول مجدداً.
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="font-display inline-flex items-center gap-2 rounded-xl bg-[#c23b2b] px-8 py-3 text-base font-extrabold text-[#faf3e6] border border-[#f2c66d] active:scale-95 transition-transform whitespace-nowrap"
            >
              <RotateCcw className="h-5 w-5" />
              إعادة المحاولة
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
