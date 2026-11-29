import type { HourlyTelemetryPoint, TelemetrySnapshot } from '../schemas/index.js';

export interface CityProfile {
  readonly id: string;
  readonly name: string;
  readonly state: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly isNcr: boolean;
  readonly pm25Night: number;
  readonly pm25Midday: number;
  readonly pm10Factor: number;
  readonly no2Peak: number;
  readonly so2Base: number;
  readonly o3Midday: number;
  readonly coUgM3Peak: number;
  readonly pblNight: number;
  readonly pblMidday: number;
  readonly tempMin: number;
  readonly tempMax: number;
  readonly rhMax: number;
}

export const CITY_DIRECTORY: readonly CityProfile[] = [
  { id: 'delhi', name: 'Delhi', state: 'Delhi NCT', latitude: 28.6139, longitude: 77.209, isNcr: true, pm25Night: 315, pm25Midday: 165, pm10Factor: 1.65, no2Peak: 112, so2Base: 24, o3Midday: 96, coUgM3Peak: 3100, pblNight: 120, pblMidday: 1050, tempMin: 7, tempMax: 19, rhMax: 86 },
  { id: 'patna', name: 'Patna', state: 'Bihar', latitude: 25.5941, longitude: 85.1376, isNcr: false, pm25Night: 270, pm25Midday: 145, pm10Factor: 1.6, no2Peak: 84, so2Base: 22, o3Midday: 88, coUgM3Peak: 2500, pblNight: 135, pblMidday: 980, tempMin: 9, tempMax: 21, rhMax: 84 },
  { id: 'muzaffarpur', name: 'Muzaffarpur', state: 'Bihar', latitude: 26.1209, longitude: 85.3647, isNcr: false, pm25Night: 260, pm25Midday: 138, pm10Factor: 1.58, no2Peak: 72, so2Base: 19, o3Midday: 84, coUgM3Peak: 2300, pblNight: 140, pblMidday: 960, tempMin: 9, tempMax: 21, rhMax: 85 },
  { id: 'mumbai', name: 'Mumbai', state: 'Maharashtra', latitude: 19.076, longitude: 72.8777, isNcr: false, pm25Night: 118, pm25Midday: 64, pm10Factor: 1.85, no2Peak: 78, so2Base: 20, o3Midday: 104, coUgM3Peak: 1850, pblNight: 240, pblMidday: 1250, tempMin: 18, tempMax: 30, rhMax: 78 },
  { id: 'bengaluru', name: 'Bengaluru', state: 'Karnataka', latitude: 12.9716, longitude: 77.5946, isNcr: false, pm25Night: 62, pm25Midday: 32, pm10Factor: 1.72, no2Peak: 58, so2Base: 14, o3Midday: 92, coUgM3Peak: 1350, pblNight: 280, pblMidday: 1450, tempMin: 15, tempMax: 27, rhMax: 74 },
  { id: 'kolkata', name: 'Kolkata', state: 'West Bengal', latitude: 22.5726, longitude: 88.3639, isNcr: false, pm25Night: 195, pm25Midday: 96, pm10Factor: 1.7, no2Peak: 92, so2Base: 26, o3Midday: 94, coUgM3Peak: 2450, pblNight: 165, pblMidday: 1100, tempMin: 13, tempMax: 25, rhMax: 82 },
  { id: 'lucknow', name: 'Lucknow', state: 'Uttar Pradesh', latitude: 26.8467, longitude: 80.9462, isNcr: false, pm25Night: 245, pm25Midday: 128, pm10Factor: 1.62, no2Peak: 88, so2Base: 21, o3Midday: 86, coUgM3Peak: 2400, pblNight: 130, pblMidday: 1020, tempMin: 8, tempMax: 20, rhMax: 84 },
  { id: 'kanpur', name: 'Kanpur', state: 'Uttar Pradesh', latitude: 26.4499, longitude: 80.3319, isNcr: false, pm25Night: 255, pm25Midday: 135, pm10Factor: 1.68, no2Peak: 90, so2Base: 28, o3Midday: 85, coUgM3Peak: 2550, pblNight: 135, pblMidday: 1000, tempMin: 8, tempMax: 20, rhMax: 83 },
  { id: 'jaipur', name: 'Jaipur', state: 'Rajasthan', latitude: 26.9124, longitude: 75.7873, isNcr: false, pm25Night: 152, pm25Midday: 78, pm10Factor: 2.05, no2Peak: 68, so2Base: 18, o3Midday: 98, coUgM3Peak: 1750, pblNight: 180, pblMidday: 1350, tempMin: 9, tempMax: 23, rhMax: 65 },
  { id: 'pune', name: 'Pune', state: 'Maharashtra', latitude: 18.5204, longitude: 73.8567, isNcr: false, pm25Night: 98, pm25Midday: 52, pm10Factor: 1.78, no2Peak: 64, so2Base: 15, o3Midday: 96, coUgM3Peak: 1550, pblNight: 230, pblMidday: 1400, tempMin: 13, tempMax: 29, rhMax: 68 },
  { id: 'hyderabad', name: 'Hyderabad', state: 'Telangana', latitude: 17.385, longitude: 78.4867, isNcr: false, pm25Night: 104, pm25Midday: 56, pm10Factor: 1.76, no2Peak: 66, so2Base: 16, o3Midday: 102, coUgM3Peak: 1600, pblNight: 245, pblMidday: 1420, tempMin: 15, tempMax: 29, rhMax: 66 },
  { id: 'chennai', name: 'Chennai', state: 'Tamil Nadu', latitude: 13.0827, longitude: 80.2707, isNcr: false, pm25Night: 68, pm25Midday: 36, pm10Factor: 1.75, no2Peak: 54, so2Base: 17, o3Midday: 95, coUgM3Peak: 1300, pblNight: 310, pblMidday: 1380, tempMin: 21, tempMax: 30, rhMax: 79 },
  { id: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat', latitude: 23.0225, longitude: 72.5714, isNcr: false, pm25Night: 146, pm25Midday: 74, pm10Factor: 1.92, no2Peak: 76, so2Base: 25, o3Midday: 106, coUgM3Peak: 1950, pblNight: 190, pblMidday: 1320, tempMin: 13, tempMax: 28, rhMax: 62 },
  { id: 'chandigarh', name: 'Chandigarh', state: 'Chandigarh', latitude: 30.7333, longitude: 76.7794, isNcr: false, pm25Night: 162, pm25Midday: 82, pm10Factor: 1.64, no2Peak: 62, so2Base: 15, o3Midday: 84, coUgM3Peak: 1700, pblNight: 150, pblMidday: 1120, tempMin: 6, tempMax: 18, rhMax: 80 },
  { id: 'gurugram', name: 'Gurugram', state: 'Haryana', latitude: 28.4595, longitude: 77.0266, isNcr: true, pm25Night: 295, pm25Midday: 152, pm10Factor: 1.72, no2Peak: 104, so2Base: 22, o3Midday: 94, coUgM3Peak: 2900, pblNight: 125, pblMidday: 1080, tempMin: 7, tempMax: 19, rhMax: 84 },
];

const DEMO_ANCHOR_ISO = '2026-01-15T00:00:00+05:30';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatHourIso(hourIndex: number): string {
  const dayOffset = Math.floor(hourIndex / 24);
  const hourOfDay = hourIndex % 24;
  const dayStr = String(15 + dayOffset).padStart(2, '0');
  const hourStr = String(hourOfDay).padStart(2, '0');
  return `2026-01-${dayStr}T${hourStr}:00:00+05:30`;
}

function computeDiurnalWeights(hour: number): {
  trap: number;
  dispersion: number;
  traffic: number;
} {
  const morningDist = Math.abs(hour - 8);
  const eveningDist = Math.abs(hour - 21);
  const middayWave = Math.max(0, Math.sin(((hour - 8) / 11) * Math.PI));
  const dispersion = hour >= 9 && hour <= 18 ? Math.pow(middayWave, 1.3) : 0;
  const trap = Math.max(0, 1 - dispersion * 0.92);
  const morningRush = Math.exp(-0.5 * Math.pow(morningDist / 2.2, 2));
  const eveningRush = Math.exp(-0.5 * Math.pow(eveningDist / 2.4, 2));
  const traffic = Math.min(1, 0.35 + 0.65 * Math.max(morningRush, eveningRush));
  return { trap, dispersion, traffic };
}

function buildHourlyPoint(city: CityProfile, hourIndex: number): HourlyTelemetryPoint {
  const hour = hourIndex % 24;
  const dayDecay = hourIndex >= 24 ? 0.97 : 1;
  const { trap, dispersion, traffic } = computeDiurnalWeights(hour);
  const pm25 = (city.pm25Midday + (city.pm25Night - city.pm25Midday) * trap) * dayDecay;
  const pbl = city.pblNight + (city.pblMidday - city.pblNight) * dispersion;
  const temp = city.tempMin + (city.tempMax - city.tempMin) * dispersion;
  const rh = city.rhMax - 28 * dispersion;
  return {
    timeIso: formatHourIso(hourIndex),
    pm2_5: round2(pm25),
    pm10: round2(pm25 * city.pm10Factor),
    no2: round2(city.no2Peak * traffic),
    so2: round2(city.so2Base * (0.75 + 0.35 * trap)),
    o3: round2(18 + (city.o3Midday - 18) * dispersion),
    coUgM3: round2(city.coUgM3Peak * traffic),
    boundaryLayerHeightM: round2(pbl),
    temperatureC: round2(temp),
    relativeHumidityPct: round2(rh),
  };
}

export function getCityById(cityId: string): CityProfile | undefined {
  const normalized = cityId.trim().toLowerCase();
  return CITY_DIRECTORY.find((c) => c.id === normalized);
}

export function buildDemoTelemetry(cityId: string, hours = 48): TelemetrySnapshot {
  const city = getCityById(cityId) ?? CITY_DIRECTORY[0];
  if (!city) {
    throw new Error('City directory cannot be empty');
  }
  const safeHours = Math.max(1, Math.min(72, Math.trunc(hours)));
  const hourly: HourlyTelemetryPoint[] = [];
  for (let i = 0; i < safeHours; i += 1) {
    hourly.push(buildHourlyPoint(city, i));
  }
  return {
    source: 'demo_offline',
    cityId: city.id,
    cityName: city.name,
    isNcr: city.isNcr,
    fetchedAtIso: DEMO_ANCHOR_ISO,
    hourly,
  };
}
