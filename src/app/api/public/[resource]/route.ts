import { ApiError, apiSuccess, readBody, respond, sameOrigin } from "@/lib/http";
import { limitRequests } from "@/lib/rate-limit";
import { teamApplicationSchema } from "@/lib/management-validation";
import { getPublicEventSettings, getPublishedAnnouncements, getPublishedProblemStatements, getVisibleCoreTeamMembers } from "@/lib/public-data";
import { listRecruitingTeams, submitTeamApplication } from "@/lib/recruitment";

const resources = {
  settings: getPublicEventSettings,
  announcements: getPublishedAnnouncements,
  "problem-statements": getPublishedProblemStatements,
  "core-team": getVisibleCoreTeamMembers,
  "find-a-team": listRecruitingTeams,
};

export async function GET(_request: Request, context: { params: Promise<{ resource: string }> }) {
  return respond(async () => {
    const { resource } = await context.params;
    if (!Object.hasOwn(resources, resource)) throw new ApiError(404, "This resource could not be found.");
    return apiSuccess(await resources[resource as keyof typeof resources]());
  });
}

export async function POST(request: Request, context: { params: Promise<{ resource: string }> }) {
  return respond(async () => {
    const { resource } = await context.params;
    if (resource !== "team-applications") throw new ApiError(404, "This resource could not be found.");
    sameOrigin(request);
    limitRequests(request, "registration");
    await submitTeamApplication(await readBody(request, teamApplicationSchema));
    return apiSuccess(null, 202);
  });
}
