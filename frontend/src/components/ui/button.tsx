import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/*
  One filled primary per view (ink), everything else outlined or quiet.
  Two sizes: default (36px) and sm (32px). Colour transitions only, 120ms.
*/
const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-base font-medium transition-colors duration-micro ease-out disabled:pointer-events-none disabled:opacity-55 aria-disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:translate-y-px",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/88",
        signal: "bg-signal text-signal-ink hover:bg-signal/90",
        outline: "border border-input/70 bg-background text-foreground hover:bg-paper-2 hover:border-input",
        secondary: "bg-paper-3 text-foreground hover:bg-paper-3/70",
        ghost: "text-ink-2 hover:bg-paper-3 hover:text-foreground",
        destructive: "border border-danger/40 bg-background text-danger hover:bg-danger-soft",
        "destructive-solid": "bg-danger text-paper hover:bg-danger/90",
        link: "h-auto px-0 text-signal underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-3.5",
        sm: "h-8 px-2.5 text-sm",
        icon: "h-9 w-9",
        "icon-sm": "h-8 w-8",
        lg: "h-9 px-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, type, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...(asChild ? {} : { type: type ?? "button" })}
      {...props}
    />
  )
})
Button.displayName = "Button"

export { Button, buttonVariants }
