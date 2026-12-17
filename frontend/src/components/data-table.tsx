import { useMemo, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { Empty, ErrorState } from "./common"

export interface Column<T> {
  header: ReactNode
  cell: (row: T) => ReactNode
  className?: string
  /** right-align numbers */
  numeric?: boolean
}

export interface EmptySpec {
  title: string
  description?: string
  action?: ReactNode
}

interface DataTableProps<T> {
  rows: T[] | undefined
  columns: Column<T>[]
  rowKey: (row: T) => string
  isLoading?: boolean
  error?: Error | null
  onRetry?: () => void
  empty?: EmptySpec | string
  /** text used for the search box; omit to hide search */
  searchText?: (row: T) => string
  searchPlaceholder?: string
  /** keep the search in the URL under this query key */
  searchParam?: string
  toolbar?: ReactNode
  pageSize?: number
  rowClassName?: (row: T) => string | undefined
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  isLoading,
  error,
  onRetry,
  empty = "No records yet",
  searchText,
  searchPlaceholder = "Filter",
  searchParam,
  toolbar,
  pageSize = 12,
  rowClassName,
}: DataTableProps<T>) {
  const [params, setParams] = useSearchParams()
  const [localQuery, setLocalQuery] = useState("")
  const query = searchParam ? (params.get(searchParam) ?? "") : localQuery
  const setQuery = (v: string) => {
    if (!searchParam) return setLocalQuery(v)
    const next = new URLSearchParams(params)
    if (v) next.set(searchParam, v)
    else next.delete(searchParam)
    setParams(next, { replace: true })
  }
  const [page, setPage] = useState(0)

  const filtered = useMemo(() => {
    if (!rows) return []
    const q = query.trim().toLowerCase()
    if (!q || !searchText) return rows
    return rows.filter((r) => searchText(r).toLowerCase().includes(q))
  }, [rows, query, searchText])

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * pageSize, current * pageSize + pageSize)
  const emptySpec: EmptySpec = typeof empty === "string" ? { title: empty } : empty

  return (
    <div className="w-full min-w-0 space-y-3">
      {(searchText || toolbar) && (
        <div className="flex flex-wrap items-center gap-2">
          {searchText && (
            <div className="relative w-full max-w-[18rem]">
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-8 pl-8 pr-8 text-base"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear filter"
                  onClick={() => setQuery("")}
                  className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-ink-3 hover:bg-paper-3 hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          {!isLoading && rows && searchText && (
            <span className="text-sm text-ink-3 tnum">
              {filtered.length === rows.length ? `${rows.length} total` : `${filtered.length} of ${rows.length}`}
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">{toolbar}</div>
        </div>
      )}

      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : !isLoading && rows && filtered.length === 0 ? (
        query ? (
          <Empty
            compact
            title={`Nothing matches “${query}”`}
            description="Check the spelling or search by ID."
            action={
              <Button size="sm" variant="outline" onClick={() => setQuery("")}>
                Clear filter
              </Button>
            }
          />
        ) : (
          <Empty title={emptySpec.title} description={emptySpec.description} action={emptySpec.action} />
        )
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c, i) => (
                <TableHead key={i} className={cn(c.numeric && "text-right", c.className)}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading || !rows
              ? Array.from({ length: 5 }, (_, r) => (
                  <TableRow key={r} className="hover:bg-transparent">
                    {columns.map((c, i) => (
                      <TableCell key={i} className={c.className}>
                        <Skeleton className={cn("h-4", i === 0 ? "w-24" : "w-full max-w-[140px]")} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : visible.map((row) => (
                  <TableRow key={rowKey(row)} className={rowClassName?.(row)}>
                    {columns.map((c, i) => (
                      <TableCell key={i} className={cn(c.numeric && "text-right", c.className)}>
                        {c.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      )}

      {!isLoading && !error && pages > 1 && (
        <div className="flex items-center justify-end gap-3 text-sm text-ink-3 tnum">
          <span>
            {current * pageSize + 1} to {Math.min(filtered.length, (current + 1) * pageSize)} of {filtered.length}
          </span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon-sm" disabled={current === 0} onClick={() => setPage(current - 1)} aria-label="Previous page">
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon-sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} aria-label="Next page">
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
