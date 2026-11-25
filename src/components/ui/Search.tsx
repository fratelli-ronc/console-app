import { Search as SearchIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SearchProps {
  value: string
  onChange: (value: string) => void
  className?: string
}

export const Search: React.FC<SearchProps> = ({
  value,
  onChange,
  className,
}) => {
  return (
    <div className={cn('relative flex-1 max-w-72', className)}>
      <SearchIcon
        size={15}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
      />

      <input
        type="text"
        placeholder="Cerca…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="w-full h-10 pl-8 pr-3 text-sm bg-background border border-border rounded-lg outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring placeholder:text-placeholder transition"
      />
    </div>
  )
}
