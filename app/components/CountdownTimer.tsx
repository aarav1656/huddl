"use client";

import { useState, useEffect, useRef } from "react";

interface CountdownTimerProps {
  deadlineTs: number;
  compact?: boolean;
}

interface TimeLeft {
  h: number;
  m: number;
  s: number;
}

function computeTimeLeft(deadlineTs: number): TimeLeft {
  const diff = Math.max(0, deadlineTs - Date.now());
  const h = Math.floor(diff / (1000 * 3600));
  const m = Math.floor((diff % (1000 * 3600)) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return { h, m, s };
}

export function CountdownTimer({ deadlineTs, compact = false }: CountdownTimerProps) {
  const [time, setTime] = useState<TimeLeft>(() => computeTimeLeft(deadlineTs));
  const [tick, setTick] = useState(false);
  const prevSRef = useRef(time.s);

  useEffect(() => {
    const id = setInterval(() => {
      const next = computeTimeLeft(deadlineTs);
      setTime(next);
      if (next.s !== prevSRef.current) {
        prevSRef.current = next.s;
        setTick(true);
        setTimeout(() => setTick(false), 160);
      }
    }, 500);
    return () => clearInterval(id);
  }, [deadlineTs]);

  const isUrgent = time.h === 0 && time.m < 30;

  if (compact) {
    return (
      <span
        className={`tabular font-display text-sm font-bold ${
          isUrgent ? "text-red-400" : "text-lime"
        }`}
      >
        {time.h > 0 ? `${time.h}h ${time.m}m` : `${time.m}m ${time.s}s`}
      </span>
    );
  }

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="flex gap-2 items-center">
      {time.h > 0 && (
        <>
          <div className={`countdown-unit ${tick ? "countdown-tick" : ""}`}>
            <div className="countdown-num">{pad(time.h)}</div>
            <div className="countdown-label">hrs</div>
          </div>
          <span className="text-warm-400 font-bold text-sm mb-3">:</span>
        </>
      )}
      <div className={`countdown-unit ${tick ? "countdown-tick" : ""}`}>
        <div className="countdown-num">{pad(time.m)}</div>
        <div className="countdown-label">min</div>
      </div>
      <span className="text-warm-400 font-bold text-sm mb-3">:</span>
      <div className={`countdown-unit ${tick && isUrgent ? "countdown-tick" : ""}`}>
        <div className={`countdown-num ${isUrgent ? "!text-red-400" : ""}`}>{pad(time.s)}</div>
        <div className="countdown-label">sec</div>
      </div>
    </div>
  );
}
