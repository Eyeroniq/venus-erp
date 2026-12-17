import * as React from "react"

import { cn } from "@/lib/utils"

/** Field recipe: constant 1px border, inset focus outline, hover tint, 36px tall to match buttons. */
export const fieldClass =
  "w-full rounded-md border border-input/70 bg-background text-base text-foreground placeholder:text-ink-3/80 transition-colors duration-micro ease-out hover:bg-paper-2/60 focus-visible:border-input focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-55 aria-[invalid=true]:border-danger"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        fieldClass,
        "flex h-9 px-3 py-1 file:border-0 file:bg-transparent file:text-sm file:font-medium [&[type=number]]:tnum",
        className,
      )}
      ref={ref}
      {...props}
    />
  )
})
Input.displayName = "Input"

export { Input }
