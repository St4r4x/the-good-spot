import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import Image from "next/image";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-heading text-lg font-bold", className)}>
      <Image src={asset("/logo-mark.png")} alt="" width={861} height={248} className="h-7 w-auto" />
      The Good Spot
    </span>
  );
}
