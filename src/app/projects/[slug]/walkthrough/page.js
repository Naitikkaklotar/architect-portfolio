import { notFound } from "next/navigation";
import Walkthrough from "@/components/Walkthrough";
import { getProjectBySlug, getProjectSlugs } from "@/lib/projects";

export async function generateStaticParams() {
  return getProjectSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) return { title: "Walkthrough" };
  return { title: `${project.title} walkthrough` };
}

export default async function WalkthroughPage({ params }) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project || project.images.length < 2) notFound();

  return (
    <Walkthrough
      images={project.images}
      title={project.title}
      category={project.category}
      backHref={`/projects/${project.slug}`}
    />
  );
}
