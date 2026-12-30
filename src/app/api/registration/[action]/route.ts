import { ApiError, apiSuccess, readBody, respond } from "@/lib/http";
import { limitRequests } from "@/lib/rate-limit";
import { registerParticipant } from "@/lib/registration-data";
import { individualSchema, createTeamSchema, joinTeamSchema, validateLegacyRollNumber, type UnifiedRegistration } from "@/lib/validation";

async function registerLegacy({ participant, ...submission }: UnifiedRegistration) {
  const rollNumber = validateLegacyRollNumber(participant);
  if (!rollNumber.success) {
    throw new ApiError(400, "Enter a valid roll number for your college, branch, and batch using the registration form at /register.");
  }
  const result = await registerParticipant({ ...submission, participant: { ...participant, rollNumber: rollNumber.data } });
  return apiSuccess({
    registrationId: result.registrations[0].registrationId,
    ...(submission.agentic?.mode === "create-team" && { teamCode: result.team?.teamCode }),
  }, 201);
}

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  return respond(async () => {
    limitRequests(request, "registration");
    const { action } = await context.params;
    if (action === "individual") {
      const { event, ...participant } = await readBody(request, individualSchema);
      return registerLegacy({ competitions: [event], agentic: undefined, participant });
    }
    if (action === "create-team") {
      const { teamName, ...participant } = await readBody(request, createTeamSchema);
      return registerLegacy({ competitions: ["agentic-ai"], agentic: { mode: action, teamName }, participant });
    }
    if (action === "join-team") {
      const { teamCode, ...participant } = await readBody(request, joinTeamSchema);
      return registerLegacy({ competitions: ["agentic-ai"], agentic: { mode: action, teamCode }, participant });
    }
    throw new ApiError(404, "This registration option could not be found.");
  });
}
