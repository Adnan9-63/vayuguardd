import { describe, expect, it } from 'vitest';
import {
  computeCpcbSubIndex,
  computeUsEpa2024Pm25Aqi,
  convertCoUgToMg,
  evaluateTelemetryAqi,
  getCpcbCategory,
  getDelhiGrapStage,
} from '../../src/lib/engine/aqi.js';
import type { HourlyTelemetryPoint, TelemetrySnapshot } from '../../src/lib/schemas/index.js';

function makeHourly(count: number, overrides: Partial<HourlyTelemetryPoint> = {}): HourlyTelemetryPoint[] {
  return Array.from({ length: count }, (_, i) => ({
    timeIso: `2026-01-15T${String(i % 24).padStart(2, '0')}:00:00+05:30`,
    pm2_5: 45,
    pm10: 80,
    no2: 35,
    so2: 15,
    o3: 40,
    coUgM3: 900,
    boundaryLayerHeightM: 600,
    temperatureC: 18,
    relativeHumidityPct: 60,
    ...overrides,
  }));
}

describe('CPCB NAQI Breakpoints & CO Conversion', () => {
  it('verifies all CPCB PM2.5 breakpoint boundaries and 500 cap', () => {
    expect(computeCpcbSubIndex('pm2_5', 0)).toBe(0);
    expect(computeCpcbSubIndex('pm2_5', 30)).toBe(50);
    expect(computeCpcbSubIndex('pm2_5', 60)).toBe(100);
    expect(computeCpcbSubIndex('pm2_5', 90)).toBe(200);
    expect(computeCpcbSubIndex('pm2_5', 120)).toBe(300);
    expect(computeCpcbSubIndex('pm2_5', 250)).toBe(400);
    expect(computeCpcbSubIndex('pm2_5', 350)).toBe(500);
    expect(computeCpcbSubIndex('pm2_5', 900)).toBe(500);
  });

  it('verifies CPCB breakpoints for PM10, NO2, SO2, O3, and CO', () => {
    expect(computeCpcbSubIndex('pm10', 50)).toBe(50);
    expect(computeCpcbSubIndex('pm10', 250)).toBe(200);
    expect(computeCpcbSubIndex('pm10', 430)).toBe(400);
    expect(computeCpcbSubIndex('pm10', 500)).toBe(500);
    expect(computeCpcbSubIndex('no2', 40)).toBe(50);
    expect(computeCpcbSubIndex('no2', 400)).toBe(400);
    expect(computeCpcbSubIndex('so2', 80)).toBe(100);
    expect(computeCpcbSubIndex('so2', 1600)).toBe(400);
    expect(computeCpcbSubIndex('o3', 50)).toBe(50);
    expect(computeCpcbSubIndex('o3', 748)).toBe(400);
    expect(computeCpcbSubIndex('co', 1.0)).toBe(50);
    expect(computeCpcbSubIndex('co', 10.0)).toBe(200);
    expect(computeCpcbSubIndex('co', 34.0)).toBe(400);
    expect(computeCpcbSubIndex('co', 60.0)).toBe(500);
  });

  it('converts Open-Meteo CO ug/m3 to mg/m3 and rejects invalid values', () => {
    expect(convertCoUgToMg(0)).toBe(0);
    expect(convertCoUgToMg(2000)).toBe(2);
    expect(convertCoUgToMg(34000)).toBe(34);
    expect(convertCoUgToMg(-10)).toBeNull();
    expect(convertCoUgToMg(Number.NaN)).toBeNull();
    expect(convertCoUgToMg(Number.POSITIVE_INFINITY)).toBeNull();
    expect(computeCpcbSubIndex('pm2_5', -1)).toBeNull();
    expect(computeCpcbSubIndex('pm2_5', Number.NaN)).toBeNull();
  });
});

describe('May 2024 US EPA PM2.5 Breakpoints & Fallback Rules', () => {
  it('verifies revised May 2024 US EPA PM2.5 breakpoints and truncation', () => {
    expect(computeUsEpa2024Pm25Aqi(0)).toEqual({ aqi: 0, category: 'Good' });
    expect(computeUsEpa2024Pm25Aqi(9.0)).toEqual({ aqi: 50, category: 'Good' });
    expect(computeUsEpa2024Pm25Aqi(9.1)).toEqual({ aqi: 51, category: 'Moderate' });
    expect(computeUsEpa2024Pm25Aqi(35.49)).toEqual({ aqi: 100, category: 'Moderate' });
    expect(computeUsEpa2024Pm25Aqi(35.5)).toEqual({ aqi: 101, category: 'Unhealthy for Sensitive Groups' });
    expect(computeUsEpa2024Pm25Aqi(55.4)).toEqual({ aqi: 150, category: 'Unhealthy for Sensitive Groups' });
    expect(computeUsEpa2024Pm25Aqi(55.5)).toEqual({ aqi: 151, category: 'Unhealthy' });
    expect(computeUsEpa2024Pm25Aqi(125.4)).toEqual({ aqi: 200, category: 'Unhealthy' });
    expect(computeUsEpa2024Pm25Aqi(125.5)).toEqual({ aqi: 201, category: 'Very Unhealthy' });
    expect(computeUsEpa2024Pm25Aqi(225.4)).toEqual({ aqi: 300, category: 'Very Unhealthy' });
    expect(computeUsEpa2024Pm25Aqi(225.5)).toEqual({ aqi: 301, category: 'Hazardous' });
    expect(computeUsEpa2024Pm25Aqi(325.4)).toEqual({ aqi: 500, category: 'Hazardous' });
    expect(computeUsEpa2024Pm25Aqi(325.5)).toEqual({ aqi: 501, category: 'Hazardous' });
    expect(computeUsEpa2024Pm25Aqi(650)).toEqual({ aqi: 999, category: 'Hazardous' });
    expect(computeUsEpa2024Pm25Aqi(-0.1)).toBeNull();
    expect(computeUsEpa2024Pm25Aqi(Number.NaN)).toBeNull();
  });

  it('falls back when <16h or <3 pollutants and flags missing PM or NH3/Pb', () => {
    const base: TelemetrySnapshot = {
      source: 'open_meteo',
      cityId: 'delhi',
      cityName: 'Delhi',
      isNcr: true,
      fetchedAtIso: '2026-01-15T00:00:00+05:30',
      hourly: makeHourly(12, { pm2_5: 100 }),
    };
    const shortRes = evaluateTelemetryAqi(base);
    expect(shortRes.standardUsed).toBe('US_EPA_2024_FALLBACK');
    expect(shortRes.fallbackReason).toContain('12h < 16h');
    expect(shortRes.unavailablePollutants['nh3']).toBe('Not available from modelled feed');
    expect(shortRes.unavailablePollutants['pb']).toBe('Not available from modelled feed');

    const fewPollutants = evaluateTelemetryAqi({
      ...base,
      hourly: makeHourly(24, { pm2_5: 80, pm10: Number.NaN, no2: -1, so2: Number.NaN, o3: -5, coUgM3: Number.NaN }),
    });
    expect(fewPollutants.standardUsed).toBe('US_EPA_2024_FALLBACK');
    expect(fewPollutants.validPollutantCount).toBe(1);

    const noPm = evaluateTelemetryAqi({
      ...base,
      hourly: makeHourly(24, { pm2_5: Number.NaN, pm10: -1, no2: 40, so2: 20, o3: 30, coUgM3: 1000 }),
    });
    expect(noPm.fallbackReason).toContain('missing PM2.5/PM10');
    expect(noPm.pm25Mean24hUgM3).toBeNull();
  });
});

describe('Delhi GRAP Stages & WHO 2021 Ratio', () => {
  it('computes CPCB categories, Delhi-NCR GRAP stages, and WHO 2021 ratio', () => {
    expect(getCpcbCategory(40)).toBe('Good');
    expect(getCpcbCategory(85)).toBe('Satisfactory');
    expect(getCpcbCategory(160)).toBe('Moderate');
    expect(getCpcbCategory(240)).toBe('Poor');
    expect(getCpcbCategory(360)).toBe('Very Poor');
    expect(getCpcbCategory(440)).toBe('Severe');
    expect(getDelhiGrapStage(180, true)).toBe('None');
    expect(getDelhiGrapStage(250, false)).toBe('None');
    expect(getDelhiGrapStage(250, true)).toBe('Stage I');
    expect(getDelhiGrapStage(350, true)).toBe('Stage II');
    expect(getDelhiGrapStage(430, true)).toBe('Stage III');
    expect(getDelhiGrapStage(475, true)).toBe('Stage IV');

    const delhi280: TelemetrySnapshot = {
      source: 'demo_offline',
      cityId: 'delhi',
      cityName: 'Delhi',
      isNcr: true,
      fetchedAtIso: '2026-01-15T00:00:00+05:30',
      hourly: makeHourly(24, { pm2_5: 280, pm10: 420 }),
    };
    const res = evaluateTelemetryAqi(delhi280);
    expect(res.standardUsed).toBe('CPCB_NAQI');
    expect(res.primaryAqi).toBe(431);
    expect(res.primaryCategory).toBe('Severe');
    expect(res.grapStage).toBe('Stage III');
    expect(res.who2021GuidelineRatio).toBe(18.67);
  });
});
