"use client";

import { CollapsibleSection } from "@/components/map-hub/CollapsibleSection";
import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import { hubMeta } from "@/components/map-hub/hubUi";
import {
  NumberSetting,
  SelectSetting,
  ZoneSetting,
} from "@/components/map-hub/route/RouteSettingFields";
import type { RouteLayerToggles } from "@/components/map-hub/route/routeLayerToggles";
import { RUNOUT_ZONES, STEEP_BANDS } from "@/lib/routePlanner/hazardZones";

type SectionProps = { planner: RoutePlanner; open: boolean; onToggle: () => void };

const ON_OFF = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
] as const;

export function RouteAreaSection({ planner, open, onToggle }: SectionProps) {
  const { settings, patchSettings } = planner;
  return (
    <CollapsibleSection
      title="Search area"
      summary={`${settings.corridor} m corridor, ${settings.resolution} m cells`}
      open={open}
      onToggle={onToggle}
    >
      <NumberSetting
        planner={planner}
        field="corridor"
        label="Corridor (m)"
        kind="limit"
        help="How far the route may stray from the line between your points or your GPX track."
      />
      <NumberSetting
        planner={planner}
        field="resolution"
        label="Cell size (m)"
        help="Smaller cells follow the terrain better but load more data. Long routes use larger cells automatically."
      />
      <SelectSetting
        label="Two-pass search"
        value={settings.hierarchical}
        options={ON_OFF}
        onChange={(hierarchical) => patchSettings({ hierarchical })}
        help="Finds a rough line on 10 m cells first, then refines it. Faster."
      />
      <NumberSetting
        planner={planner}
        field="alternatives"
        label="Routes to find"
        help="With 2 to 5, the search also looks for lines at least about 50 m away from the best one."
      />
    </CollapsibleSection>
  );
}

export function RouteSteepnessSection({ planner, open, onToggle }: SectionProps) {
  const { settings } = planner;
  return (
    <CollapsibleSection
      title="How steep"
      summary={`Track up to ${settings.maxUp}°, ground up to ${settings.maxTerrain}°`}
      open={open}
      onToggle={onToggle}
    >
      <NumberSetting
        planner={planner}
        field="maxUp"
        label="Skin track (°)"
        kind="limit"
        help="Steepest sustained climb along the route."
      />
      <NumberSetting
        planner={planner}
        field="maxTerrain"
        label="Ground slope (°)"
        kind="limit"
        help="Steepest hillside the route may cross, even on a gentle traverse."
      />
      <NumberSetting
        planner={planner}
        field="pitchDeg"
        label="Kick-turns (°)"
        kind="limit"
        help="Steepest short pitch. 0 turns short pitches off, which often leaves no alpine route."
      />
      <NumberSetting
        planner={planner}
        field="maxDown"
        label="Drops on the way up (°)"
        kind="limit"
        help="Steepest descent allowed while climbing. This does not plan the way down."
      />
      <NumberSetting
        planner={planner}
        field="descentCost"
        label="Avoid losing height"
        kind="preference"
        help="Higher values keep the route climbing steadily."
      />
    </CollapsibleSection>
  );
}

export function RouteHazardsSection({
  planner,
  open,
  onToggle,
  layers,
  onPatchLayers,
}: SectionProps & {
  layers: RouteLayerToggles;
  onPatchLayers: (patch: Partial<RouteLayerToggles>) => void;
}) {
  const { settings, patchSettings, landforms } = planner;
  const layerItems = [
    { key: "steep", label: "Steep slopes" },
    { key: "runout", label: "Avalanche runout" },
    { key: "landforms", label: "Ridges (orange) and gullies (purple)" },
  ] as const;
  return (
    <CollapsibleSection
      title="Hazards & terrain"
      summary="Steep bands, avalanche runout, map overlays"
      open={open}
      onToggle={onToggle}
    >
      <fieldset className="space-y-1">
        <legend className="text-[11px] font-semibold text-app-fg">Show on the map</legend>
        {layerItems.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2 text-[11px] text-app-fg">
            <input
              type="checkbox"
              checked={layers[key]}
              onChange={(e) => onPatchLayers({ [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
        <p className={hubMeta}>
          Steep slopes and runout appear when you zoom in.
          {landforms ? "" : " Ridges and gullies appear after a search."}
        </p>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="text-[11px] font-semibold text-app-fg">Avalanche runout (NVE)</legend>
        {RUNOUT_ZONES.map(({ key, label, color }) => (
          <ZoneSetting
            key={key}
            label={label}
            color={color}
            value={settings[key]}
            onChange={(mode) => patchSettings({ [key]: mode })}
          />
        ))}
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="text-[11px] font-semibold text-app-fg">Steep slopes (NVE)</legend>
        {STEEP_BANDS.map(({ key, label, color }) => (
          <ZoneSetting
            key={key}
            label={label}
            color={color}
            value={settings[key]}
            onChange={(mode) => patchSettings({ [key]: mode })}
          />
        ))}
        <p className={hubMeta}>
          Block is never crossed. Prefer around costs extra. Off by default here, because the ground
          slope limit already applies.
        </p>
      </fieldset>
      <NumberSetting
        planner={planner}
        field="hazardBuf"
        label="Cushion around zones (m)"
        kind="limit"
        help="Extra distance kept around zones that are not Off."
      />
      <SelectSetting
        label="Prefer ridges over gullies"
        value={settings.landforms}
        options={ON_OFF}
        onChange={(value) => patchSettings({ landforms: value })}
        kind="preference"
      />
      <NumberSetting
        planner={planner}
        field="roughnessCost"
        label="Avoid bumpy ground"
        kind="preference"
        step={0.5}
        help="Higher values look for smoother ground. 0 turns it off."
      />
    </CollapsibleSection>
  );
}
