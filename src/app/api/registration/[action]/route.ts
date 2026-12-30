import { ApiError, apiSuccess, readBody, respond } from "@/lib/http";
import { limitRequests } from "@/lib/rate-limit";
import { registerParticipant } from "@/lib/registration-data";
import { individualSchema, createTeamSchema, joinTeamSchema } from "@/lib/validation";

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  return respond(async () => {
    limitRequests(request, "registration");
    const { action } = await context.params;
    if (action === "individual") {
      const { event, ...participant } = await readBody(request, individualSchema);
      return apiSuccess(await registerParticipant({ mode: action, event, participant }), 201);
    }
    if (action === "create-team") {
      const { teamName, ...participant } = await readBody(request, createTeamSchema);
      return apiSuccess(await registerParticipant({ mode: action, teamName, participant }), 201);
    }
    if (action === "join-team") {
      const { teamCode, ...participant } = await readBody(request, joinTeamSchema);
      return apiSuccess(await registerParticipant({ mode: action, teamCode, participant }), 201);
    }
    throw new ApiError(404, "This registration option could not be found.");
  });
}
