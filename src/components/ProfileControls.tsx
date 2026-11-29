import { useRef, useState, type ReactElement, type SubmitEvent } from 'react';
import { validateHouseholdProfileClient } from '../lib/clientValidate.js';
import { CITY_DIRECTORY } from '../lib/engine/cities.js';
import type { UiCopy } from '../lib/i18n.js';
import type { HouseholdProfile } from '../lib/schemas/index.js';

export interface ProfileControlsProps {
  readonly copy: UiCopy;
  readonly profile: HouseholdProfile;
  readonly dataMode: 'live' | 'demo';
  readonly statusMessage: string;
  readonly onDataModeChange: (mode: 'live' | 'demo') => void;
  readonly onApplyProfile: (next: HouseholdProfile) => void;
}

interface FormDraft {
  cityId: string;
  roomVolume: string;
  weeklyKm: string;
  adults: string;
  children: string;
  elderly: string;
  respiratoryRisk: boolean;
  pregnant: boolean;
  cookingFuel: HouseholdProfile['home']['cookingFuel'];
  commuteMode: HouseholdProfile['commute']['mode'];
  ventilationTier: HouseholdProfile['home']['ventilationTier'];
  purifierType: HouseholdProfile['home']['purifierType'];
  sweepingMethod: HouseholdProfile['home']['sweepingMethod'];
  hasRangeHood: boolean;
  usesMosquitoCoil: boolean;
  usesIncense: boolean;
}

function makeInitialDraft(profile: HouseholdProfile): FormDraft {
  return {
    cityId: profile.cityId,
    roomVolume: String(profile.home.roomVolumeM3),
    weeklyKm: String(Math.round(profile.commute.oneWayKm * profile.commute.tripsPerDay * 5)),
    adults: String(profile.occupants.adults),
    children: String(profile.occupants.children),
    elderly: String(profile.occupants.elderly),
    respiratoryRisk: profile.occupants.respiratoryRisk,
    pregnant: profile.occupants.pregnant,
    cookingFuel: profile.home.cookingFuel,
    commuteMode: profile.commute.mode,
    ventilationTier: profile.home.ventilationTier,
    purifierType: profile.home.purifierType,
    sweepingMethod: profile.home.sweepingMethod,
    hasRangeHood: profile.home.hasRangeHood,
    usesMosquitoCoil: profile.home.usesMosquitoCoil,
    usesIncense: profile.home.usesIncense,
  };
}

function SelectField({
  id, label, value, options, onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly { value: string; label: string }[];
  readonly onChange: (val: string) => void;
}): ReactElement {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <select id={id} value={value} onChange={(e) => { onChange(e.target.value); }} className="vg-surface-alt min-h-11 rounded-lg px-3 py-2">
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </label>
  );
}

function NumberField({
  id, label, value, min, max, onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly min: number;
  readonly max: number;
  readonly onChange: (val: string) => void;
}): ReactElement {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <input id={id} type="number" min={min} max={max} value={value} onChange={(e) => { onChange(e.target.value); }} className="vg-surface-alt min-h-11 rounded-lg px-3 py-2" />
    </label>
  );
}

function PrimarySelectFields({
  copy, draft, onPatch,
}: {
  readonly copy: UiCopy;
  readonly draft: FormDraft;
  readonly onPatch: (patch: Partial<FormDraft>) => void;
}): ReactElement {
  return (
    <>
      <SelectField
        id="city-select" label={copy.cityLabel} value={draft.cityId}
        options={CITY_DIRECTORY.map((c) => ({ value: c.id, label: `${c.name} (${c.state})` }))}
        onChange={(v) => { onPatch({ cityId: v }); }}
      />
      <NumberField id="room-volume" label={copy.roomVolumeLabel} value={draft.roomVolume} min={10} max={1000} onChange={(v) => { onPatch({ roomVolume: v }); }} />
      <NumberField id="weekly-km" label={copy.weeklyKmLabel} value={draft.weeklyKm} min={0} max={1500} onChange={(v) => { onPatch({ weeklyKm: v }); }} />
      <SelectField
        id="commute-mode" label={copy.commuteModeLabel} value={draft.commuteMode}
        options={[
          { value: 'car_petrol', label: 'Car (Petrol)' }, { value: 'carpool', label: 'Carpool' },
          { value: 'auto_rickshaw', label: 'Auto Rickshaw' }, { value: 'two_wheeler', label: 'Two-Wheeler' },
          { value: 'bus_ev', label: 'Electric Bus' }, { value: 'metro', label: 'Metro Rail' },
          { value: 'walk_cycle_wfh', label: 'Walk / Cycle / WFH' },
        ]}
        onChange={(v) => { onPatch({ commuteMode: v as FormDraft['commuteMode'] }); }}
      />
    </>
  );
}

function HomeConfigFields({
  copy, draft, onPatch,
}: {
  readonly copy: UiCopy;
  readonly draft: FormDraft;
  readonly onPatch: (patch: Partial<FormDraft>) => void;
}): ReactElement {
  return (
    <>
      <SelectField
        id="cooking-fuel" label={copy.cookingFuelLabel} value={draft.cookingFuel}
        options={[
          { value: 'lpg', label: 'LPG Cylinder' }, { value: 'piped_gas', label: 'Piped Gas (PNG)' },
          { value: 'induction_grid', label: 'Grid Induction' }, { value: 'induction_solar', label: 'Rooftop Solar Induction' },
          { value: 'biomass', label: 'Solid Biomass' },
        ]}
        onChange={(v) => { onPatch({ cookingFuel: v as FormDraft['cookingFuel'] }); }}
      />
      <SelectField
        id="ventilation-tier" label={copy.ventilationLabel} value={draft.ventilationTier}
        options={[
          { value: 'leaky', label: 'Leaky (a=1.2/h)' },
          { value: 'standard', label: 'Standard (a=0.65/h)' },
          { value: 'weatherstripped', label: 'Weatherstripped (a=0.28/h)' },
        ]}
        onChange={(v) => { onPatch({ ventilationTier: v as FormDraft['ventilationTier'] }); }}
      />
      <SelectField
        id="purifier-select" label={copy.purifierLabel} value={draft.purifierType}
        options={[
          { value: 'none', label: 'None (0 m3/h)' }, { value: 'hepa_150', label: 'HEPA Purifier (150 m3/h)' },
          { value: 'cr_box_low_350', label: 'CR Box Low (350 m3/h)' }, { value: 'cr_box_med_681', label: 'CR Box Med (681 m3/h)' },
        ]}
        onChange={(v) => { onPatch({ purifierType: v as FormDraft['purifierType'] }); }}
      />
      <SelectField
        id="sweeping-select" label={copy.sweepingLabel} value={draft.sweepingMethod}
        options={[{ value: 'dry_broom', label: 'Dry Broom' }, { value: 'damp_mop', label: 'Damp Microfiber Mop' }]}
        onChange={(v) => { onPatch({ sweepingMethod: v as FormDraft['sweepingMethod'] }); }}
      />
    </>
  );
}

function OccupantAndToggleFields({
  copy, draft, onPatch,
}: {
  readonly copy: UiCopy;
  readonly draft: FormDraft;
  readonly onPatch: (patch: Partial<FormDraft>) => void;
}): ReactElement {
  const checks: { id: string; label: string; checked: boolean; toggle: (v: boolean) => void }[] = [
    { id: 'resp-check', label: copy.respiratoryLabel, checked: draft.respiratoryRisk, toggle: (v) => { onPatch({ respiratoryRisk: v }); } },
    { id: 'preg-check', label: copy.pregnantLabel, checked: draft.pregnant, toggle: (v) => { onPatch({ pregnant: v }); } },
    { id: 'hood-check', label: copy.rangeHoodLabel, checked: draft.hasRangeHood, toggle: (v) => { onPatch({ hasRangeHood: v }); } },
    { id: 'coil-check', label: copy.coilLabel, checked: draft.usesMosquitoCoil, toggle: (v) => { onPatch({ usesMosquitoCoil: v }); } },
    { id: 'incense-check', label: copy.incenseLabel, checked: draft.usesIncense, toggle: (v) => { onPatch({ usesIncense: v }); } },
  ];
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:col-span-2">
        <NumberField id="adults-input" label={copy.adultsLabel} value={draft.adults} min={0} max={20} onChange={(v) => { onPatch({ adults: v }); }} />
        <NumberField id="children-input" label={copy.childrenLabel} value={draft.children} min={0} max={20} onChange={(v) => { onPatch({ children: v }); }} />
        <NumberField id="elderly-input" label={copy.elderlyLabel} value={draft.elderly} min={0} max={20} onChange={(v) => { onPatch({ elderly: v }); }} />
      </div>
      <fieldset className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <legend className="text-sm font-medium">Sensitivities &amp; Indoor Sources</legend>
        {checks.map((c) => (
          <label key={c.id} htmlFor={c.id} className="flex min-h-11 items-center gap-2 text-sm">
            <input id={c.id} type="checkbox" checked={c.checked} onChange={(e) => { c.toggle(e.target.checked); }} className="h-5 w-5" />
            {c.label}
          </label>
        ))}
      </fieldset>
    </>
  );
}

function validateDraft(draft: FormDraft, baseCommute: HouseholdProfile['commute']): { ok: true; data: HouseholdProfile } | { ok: false; errors: string[] } {
  const wkKm = Number(draft.weeklyKm);
  if (!Number.isFinite(wkKm) || wkKm < 0 || wkKm > 1500) {
    return { ok: false, errors: ['Weekly commute distance must be between 0 and 1500 km.'] };
  }
  const trips = wkKm > 0 ? 2 : 0;
  const candidate: HouseholdProfile = {
    cityId: draft.cityId,
    occupants: {
      adults: Number(draft.adults), children: Number(draft.children), elderly: Number(draft.elderly),
      respiratoryRisk: draft.respiratoryRisk, pregnant: draft.pregnant,
    },
    home: {
      roomVolumeM3: Number(draft.roomVolume), ventilationTier: draft.ventilationTier, cookingFuel: draft.cookingFuel,
      hasRangeHood: draft.hasRangeHood, usesMosquitoCoil: draft.usesMosquitoCoil, usesIncense: draft.usesIncense,
      sweepingMethod: draft.sweepingMethod, purifierType: draft.purifierType,
    },
    commute: { ...baseCommute, mode: draft.commuteMode, oneWayKm: trips > 0 ? Math.round((wkKm / 10) * 100) / 100 : 0, tripsPerDay: trips },
  };
  return validateHouseholdProfileClient(candidate);
}

function ModeHeaderBar({
  copy, dataMode, onDataModeChange,
}: {
  readonly copy: UiCopy;
  readonly dataMode: 'live' | 'demo';
  readonly onDataModeChange: (mode: 'live' | 'demo') => void;
}): ReactElement {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 id="profile-heading" className="text-lg font-semibold">{copy.profileHeading}</h2>
      <div role="group" aria-label={copy.dataModeLabel} className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={dataMode === 'live'} onClick={() => { onDataModeChange('live'); }} className={`min-h-11 min-w-11 rounded-lg px-4 py-2 text-sm font-medium ${dataMode === 'live' ? 'vg-btn-primary' : 'vg-surface-alt'}`}>
          {copy.liveMode}
        </button>
        <button type="button" aria-pressed={dataMode === 'demo'} onClick={() => { onDataModeChange('demo'); }} className={`min-h-11 min-w-11 rounded-lg px-4 py-2 text-sm font-medium ${dataMode === 'demo' ? 'vg-btn-primary' : 'vg-surface-alt'}`}>
          {copy.demoMode}
        </button>
      </div>
    </div>
  );
}

export function ProfileControls({
  copy, profile, dataMode, statusMessage, onDataModeChange, onApplyProfile,
}: ProfileControlsProps): ReactElement {
  const alertRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<FormDraft>(() => makeInitialDraft(profile));
  const [errors, setErrors] = useState<string[]>([]);
  const onPatch = (patch: Partial<FormDraft>): void => { setDraft((prev) => ({ ...prev, ...patch })); };

  function handleSubmit(e: SubmitEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = validateDraft(draft, profile.commute);
    if (!res.ok) {
      setErrors(res.errors);
      queueMicrotask(() => { alertRef.current?.focus(); });
      return;
    }
    setErrors([]);
    onApplyProfile(res.data);
  }

  return (
    <section aria-labelledby="profile-heading" className="vg-surface rounded-xl p-4 shadow-sm">
      <ModeHeaderBar copy={copy} dataMode={dataMode} onDataModeChange={onDataModeChange} />
      <p aria-live="polite" className="vg-muted mb-3 text-sm">{statusMessage}</p>
      {errors.length > 0 && (
        <div ref={alertRef} role="alert" tabIndex={-1} className="vg-badge-danger mb-4 rounded-lg p-3 text-sm">
          <p className="font-semibold">{copy.validationHeading}</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((err) => (<li key={err}>{err}</li>))}
          </ul>
        </div>
      )}
      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <PrimarySelectFields copy={copy} draft={draft} onPatch={onPatch} />
        <HomeConfigFields copy={copy} draft={draft} onPatch={onPatch} />
        <OccupantAndToggleFields copy={copy} draft={draft} onPatch={onPatch} />
        <div className="flex items-end sm:col-span-2 lg:col-span-4">
          <button type="submit" className="vg-btn-primary min-h-11 min-w-11 rounded-lg px-5 py-2.5 text-sm font-semibold">
            {copy.updatePlanBtn}
          </button>
        </div>
      </form>
    </section>
  );
}
