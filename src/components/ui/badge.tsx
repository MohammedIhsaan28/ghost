import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-(--stroke) bg-[#f4efe6] text-foreground",
        success: "border-[#b8e4dd] bg-[#e7f8f4] text-[#0f5e56]",
        warning: "border-[#f4d8c3] bg-[#fff1e7] text-[#9b4b23]",
        destructive: "border-[#efc2b8] bg-[#ffefeb] text-[#982f1e]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
