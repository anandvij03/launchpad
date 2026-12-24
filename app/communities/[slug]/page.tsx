import { notFound, redirect } from "next/navigation";
import { getCommunityMeta } from "@/lib/communities/catalog";

export default async function CommunityRootPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const meta = getCommunityMeta(slug);
  if (!meta) notFound();

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === "string") {
      query.set(key, value);
    } else if (Array.isArray(value)) {
      for (const item of value) query.append(key, item);
    }
  }
  const qs = query.toString();
  const target = `/communities/${meta.slug}/${meta.activeCycle}`;
  redirect(qs ? `${target}?${qs}` : target);
}
