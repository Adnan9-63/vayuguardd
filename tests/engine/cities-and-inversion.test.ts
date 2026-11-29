import { describe, expect, it } from 'vitest';
import { evaluateTelemetryAqi } from '../../src/lib/engine/aqi.js';
import { buildDemoTelemetry, CITY_DIRECTORY, getCityById } from '../../src/lib/engine/cities.js';
import { analyzeThermalInversion, extractHourFromIso } from '../../src/lib/engine/inversion.js';
import { TelemetrySnapshotSchema } from '../../src/lib/schemas/index.js';

describe('Offline City Directory', () => {
  it('provides 15 Indian cities with realistic schema-compliant 48h demo telemetry', () => {
    expect(CITY_DIRECTORY).toHaveLength(15);
    expect(CITY_DIRECTORY.map((c) => c.id)).toEqual([
      'delhi', 'patna', 'muzaffarpur', 'mumbai', 'bengaluru',
      'kolkata', 'lucknow', 'kanpur', 'jaipur', 'pune',
      'hyderabad', 'chennai', 'ahmedabad', 'chandigarh', 'gurugram',
    ]);
    for (const city of CITY_DIRECTORY) {
      const snap = buildDemoTelemetry(city.id, 48);
      expect(TelemetrySnapshotSchema.safeParse(snap).success).toBe(true);
      expect(snap.hourly).toHaveLength(48);
      expect(getCityById(city.id)?.name).toBe(city.name);
    }
    expect(buildDemoTelemetry('unknown-city').cityId).toBe('delhi');
  });
});

describe('Worked Delhi 280 ug/m3 Thermal Inversion Math', () => {
  it('detects inversion traps and midday CO2 < 1000 ppm window at 280 ug/m3', () => {
    const hourly = Array.from({ length: 48 }, (_, idx) => {
      const hour = idx % 24;
      const isMidday = hour >= 12 && hour <= 15;
      return {
        timeIso: `2026-01-${String(15 + Math.floor(idx / 24)).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00+05:30`,
        pm2_5: isMidday ? 160 : 304,
        pm10: isMidday ? 240 : 440,
        no2: 95,
        so2: 22,
        o3: isMidday ? 95 : 22,
        coUgM3: 2800,
        boundaryLayerHeightM: isMidday ? 1050 : 120,
        temperatureC: isMidday ? 18 : 8,
        relativeHumidityPct: isMidday ? 52 : 86,
      };
    });
    const aqi = evaluateTelemetryAqi({
      source: 'demo_offline', cityId: 'delhi', cityName: 'Delhi', isNcr: true,
      fetchedAtIso: '2026-01-15T00:00:00+05:30', hourly,
    });
    expect(aqi.pm25Mean24hUgM3).toBe(280);
    expect(aqi.primaryAqi).toBe(431);
    expect(aqi.grapStage).toBe('Stage III');
    expect(aqi.who2021GuidelineRatio).toBe(18.67);

    const inv = analyzeThermalInversion(hourly);
    expect(inv.inversionTrapWindows.length).toBeGreaterThanOrEqual(2);
    expect(inv.peakTrappedPm25UgM3).toBe(304);
    expect(inv.optimalVentilationWindow?.kind).toBe('dispersion_ventilation');
    expect(inv.optimalVentilationWindow?.recommendedCo2TargetPpm).toBe(1000);
  });
});

describe('Inversion Edge Cases', () => {
  it('handles empty, malformed, and partial telemetry cleanly', () => {
    expect(extractHourFromIso('invalid-iso')).toBe(0);
    expect(extractHourFromIso('2026-01-15T14:00:00Z')).toBe(14);
    const empty = analyzeThermalInversion([]);
    expect(empty.optimalVentilationWindow).toBeNull();
    expect(empty.inversionTrapWindows).toHaveLength(0);

    const lowClean = analyzeThermalInversion([
      {
        timeIso: '2026-01-15T06:00:00+05:30',
        pm2_5: 180, pm10: 250, no2: 60, so2: 15, o3: 30, coUgM3: 1200,
        boundaryLayerHeightM: 220, temperatureC: 10, relativeHumidityPct: 80,
      },
      {
        timeIso: '2026-01-15T13:00:00+05:30',
        pm2_5: 40, pm10: 70, no2: 20, so2: 10, o3: 65, coUgM3: 700,
        boundaryLayerHeightM: 1200, temperatureC: 22, relativeHumidityPct: 50,
      },
    ]);
    expect(lowClean.inversionTrapWindows).toHaveLength(1);
    expect(lowClean.optimalVentilationWindow?.startHour).toBe(13);
    expect(lowClean.optimalVentilationWindow?.guidance).toContain('CO2 < 1000 ppm');
  });
});
