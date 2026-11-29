export interface Breakpoint {
  readonly bpLo: number;
  readonly bpHi: number;
  readonly iLo: number;
  readonly iHi: number;
  readonly category: string;
}

export type CpcbPollutantKey = 'pm2_5' | 'pm10' | 'no2' | 'so2' | 'o3' | 'co';

export const CPCB_BREAKPOINTS: Record<CpcbPollutantKey, readonly Breakpoint[]> = {
  pm2_5: [
    { bpLo: 0, bpHi: 30, iLo: 0, iHi: 50, category: 'Good' },
    { bpLo: 30, bpHi: 60, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bpLo: 60, bpHi: 90, iLo: 101, iHi: 200, category: 'Moderate' },
    { bpLo: 90, bpHi: 120, iLo: 201, iHi: 300, category: 'Poor' },
    { bpLo: 120, bpHi: 250, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bpLo: 250, bpHi: 350, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  pm10: [
    { bpLo: 0, bpHi: 50, iLo: 0, iHi: 50, category: 'Good' },
    { bpLo: 50, bpHi: 100, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bpLo: 100, bpHi: 250, iLo: 101, iHi: 200, category: 'Moderate' },
    { bpLo: 250, bpHi: 350, iLo: 201, iHi: 300, category: 'Poor' },
    { bpLo: 350, bpHi: 430, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bpLo: 430, bpHi: 500, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  no2: [
    { bpLo: 0, bpHi: 40, iLo: 0, iHi: 50, category: 'Good' },
    { bpLo: 40, bpHi: 80, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bpLo: 80, bpHi: 180, iLo: 101, iHi: 200, category: 'Moderate' },
    { bpLo: 180, bpHi: 280, iLo: 201, iHi: 300, category: 'Poor' },
    { bpLo: 280, bpHi: 400, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bpLo: 400, bpHi: 520, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  so2: [
    { bpLo: 0, bpHi: 40, iLo: 0, iHi: 50, category: 'Good' },
    { bpLo: 40, bpHi: 80, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bpLo: 80, bpHi: 380, iLo: 101, iHi: 200, category: 'Moderate' },
    { bpLo: 380, bpHi: 800, iLo: 201, iHi: 300, category: 'Poor' },
    { bpLo: 800, bpHi: 1600, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bpLo: 1600, bpHi: 2400, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  o3: [
    { bpLo: 0, bpHi: 50, iLo: 0, iHi: 50, category: 'Good' },
    { bpLo: 50, bpHi: 100, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bpLo: 100, bpHi: 168, iLo: 101, iHi: 200, category: 'Moderate' },
    { bpLo: 168, bpHi: 208, iLo: 201, iHi: 300, category: 'Poor' },
    { bpLo: 208, bpHi: 748, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bpLo: 748, bpHi: 1000, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  co: [
    { bpLo: 0, bpHi: 1.0, iLo: 0, iHi: 50, category: 'Good' },
    { bpLo: 1.0, bpHi: 2.0, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bpLo: 2.0, bpHi: 10.0, iLo: 101, iHi: 200, category: 'Moderate' },
    { bpLo: 10.0, bpHi: 17.0, iLo: 201, iHi: 300, category: 'Poor' },
    { bpLo: 17.0, bpHi: 34.0, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bpLo: 34.0, bpHi: 50.0, iLo: 401, iHi: 500, category: 'Severe' },
  ],
};

export const US_EPA_2024_PM25_BREAKPOINTS: readonly Breakpoint[] = [
  { bpLo: 0.0, bpHi: 9.0, iLo: 0, iHi: 50, category: 'Good' },
  { bpLo: 9.1, bpHi: 35.4, iLo: 51, iHi: 100, category: 'Moderate' },
  { bpLo: 35.5, bpHi: 55.4, iLo: 101, iHi: 150, category: 'Unhealthy for Sensitive Groups' },
  { bpLo: 55.5, bpHi: 125.4, iLo: 151, iHi: 200, category: 'Unhealthy' },
  { bpLo: 125.5, bpHi: 225.4, iLo: 201, iHi: 300, category: 'Very Unhealthy' },
  { bpLo: 225.5, bpHi: 325.4, iLo: 301, iHi: 500, category: 'Hazardous' },
  { bpLo: 325.5, bpHi: 500.4, iLo: 501, iHi: 849, category: 'Hazardous' },
];
