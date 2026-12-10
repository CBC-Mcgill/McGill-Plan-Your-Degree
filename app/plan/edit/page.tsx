import type { Metadata } from "next";
import { EditRequirements } from "@/components/plan/edit-requirements";

export const metadata: Metadata = { title: "Edit requirements" };

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-page px-8 py-12 max-md:px-4 max-md:py-6">
      <EditRequirements />
    </div>
  );
}
