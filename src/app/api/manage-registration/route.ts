import { apiSuccess, readBody, respond, sameOrigin } from "@/lib/http";
import { deadlineClock } from "@/lib/deadlines";
import { submitManagementRequest } from "@/lib/management-requests";
import { managementRequestSchema } from "@/lib/management-validation";

export async function GET() {
  return apiSuccess(await deadlineClock());
}

export async function POST(request: Request) {
  return respond(async () => {
    sameOrigin(request);
    await submitManagementRequest(await readBody(request, managementRequestSchema), request);
    return apiSuccess(null, 202);
  });
}
