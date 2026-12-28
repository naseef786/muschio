import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "../utils/cn";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
  variant?: "primary" | "secondary" | "outline" | "accent" | "ghost" | "gold";
  size?: "sm" | "md" | "lg" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(
          "inline-flex items-center justify-center font-sans font-medium tracking-editorial uppercase text-xs transition-all duration-300 select-none disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent",
          {
            "border border-luxury-text bg-luxury-text text-luxury-canvas hover:border-accent hover:bg-accent hover:text-white":
              variant === "primary",
            "border border-accent bg-accent text-white hover:border-accent-hover hover:bg-accent-hover":
              variant === "accent",
            "border border-luxury-border bg-luxury-surface2 text-luxury-text hover:border-luxury-borderBold hover:bg-luxury-surface":
              variant === "secondary",
            "border border-luxury-borderBold bg-transparent text-luxury-text hover:border-luxury-text hover:bg-luxury-surface2":
              variant === "outline",
            "bg-transparent text-luxury-muted hover:text-luxury-text":
              variant === "ghost",
            "border border-gold bg-gold/10 text-gold hover:bg-gold hover:text-black":
              variant === "gold",
          },
          {
            "h-9 px-4 py-2 text-[11px]": size === "sm",
            "h-12 px-6 py-3 text-xs tracking-[0.15em]": size === "md",
            "h-14 px-8 py-4 text-sm tracking-[0.2em] font-medium": size === "lg",
            "h-10 w-10 p-0": size === "icon",
          },
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
