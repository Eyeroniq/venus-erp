import * as React from "react"

import { cn } from "@/lib/utils"
import { fieldClass } from "./input"

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(({ className, ...props }, ref) => {
  return <textarea className={cn(fieldClass, "flex min-h-[5.5rem] resize-y px-3 py-2", className)} ref={ref} {...props} />
})
Textarea.displayName = "Textarea"

export { Textarea }
