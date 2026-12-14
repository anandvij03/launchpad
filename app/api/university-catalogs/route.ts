import { withAuth } from "@workos-inc/authkit-nextjs";
import { unstable_cache } from "next/cache";
import { discoverCatalogs, subjectDegrees, searchCatalogPrograms } from "@/lib/universityCatalogs";

const getCatalogs = unstable_cache(discoverCatalogs, ["program-catalog-index-v5"], { revalidate: 900 });
const getSubject = unstable_cache(subjectDegrees, ["subject-degrees-v5"], { revalidate: 900 });

export async function GET(request: Request) {
  const { user } = await withAuth();
  if (!user) return new Response(null, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^0[a-z0-9]{6}[0-9]{2}$/.test(id)) return new Response(null, { status: 400 });
  try {
    const record = await fetch(`https://api.ror.org/v2/organizations/${id}`, {
      next: { revalidate: 86400 }, signal: AbortSignal.timeout(5000),
    });
    if (!record.ok) throw Error("Institution lookup failed");
    const { links } = await record.json() as { links: { type: string; value: string }[] };
    const site = links.find(link => link.type === "website");
    const query = new URL(request.url).searchParams.get("q")?.trim().toLowerCase();
    if (!site) return Response.json({ catalogs: [], programs: [], partial: false });
    const index = await getCatalogs(site.value);
    if (!query || query.length < 2) return Response.json({ catalogs: index.catalogs, partial: index.partial });
    return Response.json(await searchCatalogPrograms(index, query, getSubject));
  } catch {
    return Response.json({ error: "Catalog lookup unavailable" }, { status: 502 });
  }
}
