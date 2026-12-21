import { notFound } from "next/navigation";
import ObjectsView from "@/components/ObjectsView";
import { RESOURCES } from "@/lib/resources";

export default async function ObjectsPage({ params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (!RESOURCES[resource]) notFound();
  return <ObjectsView resourceKey={resource} />;
}
