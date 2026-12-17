import { useState } from "react"
import { format } from "date-fns"
import { CalendarIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

interface DatePickerProps {
  date: Date | undefined
  setDate: (date: Date | undefined) => void
  className?: string
  id?: string
}

export function DatePicker({ date, setDate, className, id }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant={"outline"}
          className={cn("w-full justify-start px-3 text-left font-normal", !date && "text-ink-3", className)}
        >
          <CalendarIcon className="text-ink-3" />
          <span className="truncate">{date ? format(date, "dd MMM yyyy") : "Pick a date"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date}
          onSelect={(d) => {
            setDate(d)
            if (d) setOpen(false)
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  )
}
