import { ListPageSkeleton } from "@/components/skeleton";

/** Shown instantly while a staff page loads, so clicking in the sidebar always responds. */
export default function Loading() {
  return <ListPageSkeleton />;
}
