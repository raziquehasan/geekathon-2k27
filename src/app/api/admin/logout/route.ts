import { clearAdminSession, requireAdmin } from "@/lib/auth";
import { apiSuccess, respond } from "@/lib/http";

export async function POST(request: Request) {
  return respond(async () => {
    await requireAdmin(request);
    await clearAdminSession();
    return apiSuccess(null);
  });
}
