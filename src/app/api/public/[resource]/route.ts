import { ApiError, apiSuccess, respond } from "@/lib/http";
import { getPublicEventSettings, getPublishedAnnouncements, getPublishedProblemStatements, getVisibleCoreTeamMembers } from "@/lib/public-data";

const resources = {
  settings: getPublicEventSettings,
  announcements: getPublishedAnnouncements,
  "problem-statements": getPublishedProblemStatements,
  "core-team": getVisibleCoreTeamMembers,
};

export async function GET(_request: Request, context: { params: Promise<{ resource: string }> }) {
  return respond(async () => {
    const { resource } = await context.params;
    if (!Object.hasOwn(resources, resource)) throw new ApiError(404, "This resource could not be found.");
    return apiSuccess(await resources[resource as keyof typeof resources]());
  });
}
