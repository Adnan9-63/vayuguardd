import { handlePlanRequest } from '../server/handler.js';

export async function POST(request: Request): Promise<Response> {
  return handlePlanRequest(request);
}
