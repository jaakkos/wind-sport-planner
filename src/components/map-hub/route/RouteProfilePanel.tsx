"use client";

import { useMemo, useState, type PointerEvent } from "react";

import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import { hubMeta } from "@/components/map-hub/hubUi";
import { ASPECT_SECTORS, aspectSector } from "@/lib/routePlanner/aspect";
import {
  buildProfileSeries,
  gradeAt,
  gradeColor,
  indexAtDistance,
  routeColor,
  routeLabel,
  type ProfileSeries,
} from "@/lib/routePlanner/profile";

const W = 640;
const H = 180;
const LEFT = 40;
const RIGHT = 10;
const TOP = 8;
const BOTTOM = 138;
const ASPECT_Y = 162;
const ASPECT_H = 12;

const GRADE_LEGEND = [
  { label: "gentle", color: "#2e7d32" },
  { label: "steep", color: "#c47a00" },
  { label: "over your limit", color: "#c44300" },
  { label: "down", color: "#2b59c3" },
];

/** Elevation profile of the drawn routes. Hovering marks the spot on the map. */
export function RouteProfilePanel({
  planner,
  className = "",
}: {
  planner: RoutePlanner;
  className?: string;
}) {
  const { displayRoutes, selected, settings, setHover } = planner;
  const [cursor, setCursor] = useState<number | null>(null);
  const all = useMemo(() => displayRoutes.map(buildProfileSeries), [displayRoutes]);
  const main = all[selected];
  if (!main) return null;

  const maxDist = Math.max(1, ...all.map((s) => s.totalM));
  const lo = Math.min(...all.map((s) => s.zMin));
  const hi = Math.max(...all.map((s) => s.zMax));
  const pad = Math.max(5, (hi - lo) * 0.08);
  const x = (d: number) => LEFT + ((W - LEFT - RIGHT) * d) / maxDist;
  const y = (z: number) => TOP + (BOTTOM - TOP) * (1 - (z - lo + pad) / (hi - lo + 2 * pad));
  const at = cursor !== null && cursor < main.path.length ? cursor : null;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const d = ((px - LEFT) / (W - LEFT - RIGHT)) * maxDist;
    const i = indexAtDistance(main, Math.max(0, Math.min(main.totalM, d)));
    const p = main.path[i];
    if (!p) return;
    setCursor(i);
    setHover({ lat: p[0], lon: p[1] });
  };
  const onLeave = () => {
    setCursor(null);
    setHover(null);
  };

  return (
    <section
      aria-label="Elevation profile"
      className={`rounded-2xl border border-app-border bg-app-surface/95 p-2.5 text-app-fg shadow-[var(--app-shadow-hub)] backdrop-blur-sm ${className}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[11px] font-semibold">Elevation, {routeLabel(selected)}</h2>
        <p className={`${hubMeta} tabular-nums`}>
          {at !== null ? describeSpot(main, at) : "Move over the profile to find a spot on the map"}
        </p>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 block w-full touch-none"
        role="img"
        aria-label={`Elevation from ${Math.round(main.zMin)} to ${Math.round(main.zMax)} metres over ${(main.totalM / 1000).toFixed(2)} km`}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
      >
        <ProfileAxes x={x} y={y} maxDist={maxDist} lo={lo} hi={hi} />
        {all.map((s, i) =>
          i === selected ? null : (
            <polyline
              key={i}
              points={linePoints(s, x, y)}
              fill="none"
              stroke={routeColor(i)}
              strokeWidth={1.5}
              strokeDasharray="5 3"
            />
          ),
        )}
        {main.path.map((_, i) => {
          if (i === 0 || !Number.isFinite(main.z[i]! - main.z[i - 1]!)) return null;
          return (
            <line
              key={i}
              x1={x(main.dist[i - 1]!)}
              y1={y(main.z[i - 1]!)}
              x2={x(main.dist[i]!)}
              y2={y(main.z[i]!)}
              stroke={gradeColor(gradeAt(main, i), settings.maxUp)}
              strokeWidth={3.5}
              strokeLinecap="round"
            />
          );
        })}
        <text x={LEFT - 4} y={ASPECT_Y + 9} textAnchor="end" fontSize={9} fill="currentColor">
          Faces
        </text>
        {main.path.map((_, i) => {
          const sector = i > 0 ? aspectSector(main.aspect[i]!) : null;
          return sector ? (
            <rect
              key={i}
              x={x(main.dist[i - 1]!)}
              y={ASPECT_Y}
              width={x(main.dist[i]!) - x(main.dist[i - 1]!) + 0.5}
              height={ASPECT_H}
              fill={sector.color}
            />
          ) : null;
        })}
        {at !== null ? (
          <line
            x1={x(main.dist[at]!)}
            x2={x(main.dist[at]!)}
            y1={TOP}
            y2={ASPECT_Y + ASPECT_H}
            stroke="currentColor"
            strokeDasharray="3 2"
          />
        ) : null}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-app-fg-muted">
        <Legend title="Grade" items={GRADE_LEGEND} />
        <Legend title="Faces" items={ASPECT_SECTORS} />
      </div>
    </section>
  );
}

function linePoints(s: ProfileSeries, x: (d: number) => number, y: (z: number) => number) {
  return s.dist
    .map((d, i) => (Number.isFinite(s.z[i]) ? `${x(d)},${y(s.z[i]!)}` : ""))
    .filter(Boolean)
    .join(" ");
}

function describeSpot(s: ProfileSeries, i: number): string {
  const z = s.z[i]!;
  const facing = aspectSector(s.aspect[i]!);
  return [
    `${(s.dist[i]! / 1000).toFixed(2)} km`,
    Number.isFinite(z) ? `${Math.round(z)} m` : "no elevation",
    `grade ${gradeAt(s, i).toFixed(0)}°`,
    ...(facing ? [`faces ${facing.label}`] : []),
  ].join(", ");
}

function ProfileAxes({
  x,
  y,
  maxDist,
  lo,
  hi,
}: {
  x: (d: number) => number;
  y: (z: number) => number;
  maxDist: number;
  lo: number;
  hi: number;
}) {
  const steps = [0, 0.25, 0.5, 0.75, 1];
  return (
    <g fill="currentColor" fontSize={9}>
      {steps.map((t) => {
        const z = lo + (hi - lo) * t;
        return (
          <g key={`z${t}`}>
            <line x1={LEFT} x2={W - RIGHT} y1={y(z)} y2={y(z)} stroke="currentColor" opacity={0.12} />
            <text x={LEFT - 4} y={y(z) + 3} textAnchor="end">
              {Math.round(z)}
            </text>
          </g>
        );
      })}
      {steps.map((t) => (
        <text key={`d${t}`} x={x(maxDist * t)} y={BOTTOM + 14} textAnchor={t === 1 ? "end" : "middle"}>
          {((maxDist * t) / 1000).toFixed(1)}
          {t === 1 ? " km" : ""}
        </text>
      ))}
    </g>
  );
}

function Legend({
  title,
  items,
}: {
  title: string;
  items: ReadonlyArray<{ label: string; color: string }>;
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-1.5">
      <span className="font-medium">{title}:</span>
      {items.map(({ label, color }) => (
        <span key={label} className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
          {label}
        </span>
      ))}
    </span>
  );
}
