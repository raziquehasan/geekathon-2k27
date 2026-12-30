import { apiSuccess, readBody, respond } from "@/lib/http";
import { limitRequests } from "@/lib/rate-limit";
import { registerParticipant } from "@/lib/registration-data";
import { unifiedRegistrationSchema } from "@/lib/validation";

export async function POST(request: Request) {
  return respond(async () => {
    limitRequests(request, "registration");
    const submission = await readBody(request, unifiedRegistrationSchema);
    return apiSuccess(await registerParticipant(submission), 201);
  });
}
