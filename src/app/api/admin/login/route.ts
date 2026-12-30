import bcrypt from "bcryptjs";
import { z } from "zod";
import { adminEmail, canSignAdminSession, setAdminSession } from "@/lib/auth";
import { ApiError, apiSuccess, readBody, respond, sameOrigin } from "@/lib/http";
import { limitRequests } from "@/lib/rate-limit";

const credentials = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(72),
});

export async function POST(request: Request) {
  return respond(async () => {
    sameOrigin(request);
    limitRequests(request, "login");
    const { email, password } = await readBody(request, credentials);
    const hash = process.env.ADMIN_PASSWORD_HASH;
    const configuredEmail = adminEmail();
    if (!canSignAdminSession() || !configuredEmail || !hash || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash)) {
      throw new ApiError(503, "Administrator access needs to be configured.");
    }
    const valid = Buffer.byteLength(password) <= 72 && await bcrypt.compare(password, hash);
    if (!valid || email !== configuredEmail) throw new ApiError(401, "The email or password is incorrect.");
    await setAdminSession(configuredEmail);
    return apiSuccess(null);
  });
}
