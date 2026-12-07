import { ApiError } from "@/lib/api/client";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { getDeveloperContact } from "@/services/developers";
import { findProjectDeveloperId } from "@/services/projects";

/**
 * GET /api/projects/{id}/developer-contact
 *
 * The project's developer's public contact details, for the project cards' "Contact" (rezide.in's
 * Contact Builder form). A card knows only its project's id, so the developer is found here on the
 * server, and only names, phone numbers, emails and the office address are returned, as by
 * /api/developers/{id}/contact. An invalid id never reaches the backend.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/projects/[id]/developer-contact">) {
  const { id } = await params;
  const notFound = () => Response.json({ message: "Developer details are not available for this project." }, { status: 404 });
  if (!BACKEND_ID_PATTERN.test(id)) return notFound();
  try {
    const developerId = await findProjectDeveloperId(id);
    if (!developerId) return notFound();
    return Response.json(await getDeveloperContact(developerId));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return notFound();
    if (!(error instanceof ApiError)) console.error(`GET /api/projects/${id}/developer-contact failed`, error);
    return Response.json({ message: "Unable to fetch contact details. Please try again." }, { status: 502 });
  }
}
