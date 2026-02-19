import * as React from "react"

import { cn } from "@/lib/utils"

// Auto-generate unique IDs for form fields to prevent browser warnings
let textareaIdCounter = 0;
const generateTextareaId = () => `textarea-${++textareaIdCounter}`;

const Textarea = React.forwardRef(({ className, id, name, ...props }, ref) => {
  // Auto-generate id if not provided (prevents browser autofill warnings)
  const textareaId = id || generateTextareaId();
  
  return (
    <textarea
      id={textareaId}
      name={name || textareaId}
      className={cn(
        "flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className
      )}
      ref={ref}
      {...props} />
  );
})
Textarea.displayName = "Textarea"

export { Textarea }
