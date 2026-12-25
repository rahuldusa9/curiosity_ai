import Link from "next/link";
import { SurfaceCard } from "@/components/ui/DesignPrimitives";

export default function NotFound() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#FAF8F3] px-5">
      <SurfaceCard className="max-w-md space-y-4 p-7 text-center">
        <div className="text-xs font-medium text-[#6D59A2]">404</div>
        <h2 className="font-editorial text-2xl font-semibold text-[#292735]">
          Page not found
        </h2>
        <p className="text-sm leading-relaxed text-[#625F6E]">
          We couldn&apos;t find the page you were looking for. Head back to Curiosity to keep exploring.
        </p>
        <div className="pt-1">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-full bg-[#292735] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#3A374A]"
          >
            Back to Home
          </Link>
        </div>
      </SurfaceCard>
    </div>
  );
}
