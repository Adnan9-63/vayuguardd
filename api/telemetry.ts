import { handleTelemetryRequest } from '../server/handler.js';

export async function GET(request: Request): Promise<Response> {
  return handleTelemetryRequest(request);
}
