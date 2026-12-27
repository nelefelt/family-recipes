"use client";

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

export const Toaster = ({ ...props }: ToasterProps) => (
  <Sonner
    theme="light"
    className="toaster group"
    icons={{
      success: <CircleCheckIcon className="size-4" />,
      info: <InfoIcon className="size-4" />,
      warning: <TriangleAlertIcon className="size-4" />,
      error: <OctagonXIcon className="size-4" />,
      loading: <Loader2Icon className="size-4 animate-spin" />,
    }}
    style={
      {
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "var(--border)",
        "--border-radius": "var(--radius)",
      } as CSSProperties
    }
    toastOptions={{
      classNames: {
        toast: "font-sans shadow-lg shadow-foreground/5",
        title: "font-semibold",
        description: "text-muted-foreground",
        icon: "text-primary",
        // Ångra after removing a favourite. Sonner styles its own button, so these override it.
        actionButton:
          "!h-9 !rounded-full !bg-primary !px-4 !text-[13px] !font-semibold !text-primary-foreground hover:!bg-primary-hover",
      },
    }}
    {...props}
  />
);
