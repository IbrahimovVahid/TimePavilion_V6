import * as React from "react"

import { cn } from "@/lib/utils"

// Auto-generate unique IDs for form fields to prevent browser warnings
let inputIdCounter = 0;
const generateInputId = () => `input-${++inputIdCounter}`;

const Input = React.forwardRef(({ className, type, id, name, ...props }, ref) => {
  // Auto-generate id if not provided (prevents browser autofill warnings)
  const inputId = id || generateInputId();
  
  return (
    <input
      type={type}
      id={inputId}
      name={name || inputId}
      className={cn(
        "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className
      )}
      ref={ref}
      {...props} />
  );
})
Input.displayName = "Input"

export { Input }
