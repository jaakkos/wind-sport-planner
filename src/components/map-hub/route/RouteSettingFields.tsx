"use client";

import { useEffect, useState } from "react";

import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import { hubInput, hubMeta } from "@/components/map-hub/hubUi";
import {
  clampSetting,
  settingRange,
  type NumericRouteSetting,
} from "@/lib/routePlanner/settings";
import type { ZoneMode } from "@/lib/routePlanner/hazardZones";

/** Limits are never crossed; preferences only make ground more expensive. */
type SettingKind = "limit" | "preference";

export const settingFieldId = (field: NumericRouteSetting) => `route-setting-${field}`;

function KindTag({ kind }: { kind?: SettingKind }) {
  if (!kind) return null;
  return (
    <span className="rounded bg-app-accent-muted px-1 text-[9px] font-medium text-app-fg-muted">
      {kind === "limit" ? "Limit" : "Preference"}
    </span>
  );
}

export function NumberSetting({
  planner,
  field,
  label,
  help,
  kind,
  step = 1,
}: {
  planner: RoutePlanner;
  field: NumericRouteSetting;
  label: string;
  help: string;
  kind?: SettingKind;
  step?: number;
}) {
  const value = planner.settings[field];
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  /** Only commit finished edits, so typing "15" does not pass through "1". */
  const commit = () => {
    const n = text.trim() === "" ? NaN : Number(text);
    const next = Number.isFinite(n) ? clampSetting(field, n) : value;
    setText(String(next));
    if (next !== value) planner.patchSettings({ [field]: next });
  };

  return (
    <label className="block text-[11px] text-app-fg">
      <span className="flex items-center justify-between gap-1 font-medium">
        {label}
        <KindTag kind={kind} />
      </span>
      <input
        id={settingFieldId(field)}
        type="number"
        inputMode="decimal"
        {...settingRange(field)}
        step={step}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        className={hubInput}
      />
      <span className={hubMeta}>{help}</span>
    </label>
  );
}

export function SelectSetting<T extends string>({
  label,
  value,
  options,
  onChange,
  help,
  kind,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  help?: string;
  kind?: SettingKind;
}) {
  return (
    <label className="block text-[11px] text-app-fg">
      <span className="flex items-center justify-between gap-1 font-medium">
        {label}
        <KindTag kind={kind} />
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={hubInput}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {help ? <span className={hubMeta}>{help}</span> : null}
    </label>
  );
}

const ZONE_OPTIONS: ReadonlyArray<{ value: ZoneMode; label: string }> = [
  { value: "avoid", label: "Block" },
  { value: "penalize", label: "Prefer around" },
  { value: "ignore", label: "Off" },
];

export function ZoneSetting({
  label,
  color,
  value,
  onChange,
}: {
  label: string;
  color: string;
  value: ZoneMode;
  onChange: (value: ZoneMode) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-[11px] text-app-fg">
      <span
        className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-app-border"
        style={{ backgroundColor: color }}
        aria-hidden
      />
      <span className="flex-1">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as ZoneMode)}
        className="rounded-lg border border-app-border bg-app-surface px-1.5 py-1 text-[11px] text-app-fg focus:border-app-accent focus:outline-none focus:ring-2 focus:ring-app-accent/20"
      >
        {ZONE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
