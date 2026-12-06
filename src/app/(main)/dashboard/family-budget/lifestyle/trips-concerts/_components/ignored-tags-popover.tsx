"use client";

import { useState } from "react";

import { Filter, Lock, Plus, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { TravelTagExclusion } from "@/lib/schemas/travel-config";

import { ignoreTravelTag, unignoreTravelTag } from "../../../_components/use-travel-config-query";

interface IgnoredTagsPopoverProps {
  tagExclusions: TravelTagExclusion[];
}

export function IgnoredTagsPopover({ tagExclusions }: IgnoredTagsPopoverProps) {
  const [newTag, setNewTag] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const builtInTags = tagExclusions.filter((t) => t.isBuiltIn);
  const customTags = tagExclusions.filter((t) => !t.isBuiltIn);

  const handleAddTag = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newTag.trim();
    if (!trimmed || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const ok = await ignoreTravelTag({ tag: trimmed, category: "manual" });
      if (ok) {
        setNewTag("");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="xs" className="h-7 gap-1.5 text-xs font-medium">
          <Filter className="text-muted-foreground size-3.5" />
          <span>Ignored Tags</span>
          <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
            {tagExclusions.length}
          </Badge>
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle className="text-xs font-semibold">Manage Ignored Tags</PopoverTitle>
          <PopoverDescription className="text-[11px]">
            Ignored tags never create suggested or confirmed travel episodes.
          </PopoverDescription>
        </PopoverHeader>

        <form onSubmit={handleAddTag} className="flex items-center gap-1.5">
          <Input
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="e.g. bolt-food, uber-eats"
            aria-label="Tag to ignore"
            className="h-7 text-xs"
          />
          <Button type="submit" size="xs" disabled={!newTag.trim() || isSubmitting} className="h-7 shrink-0 gap-1 px-2">
            <Plus className="size-3" />
            <span>Add</span>
          </Button>
        </form>

        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
              Merchant &amp; Manual ({customTags.length})
            </span>
            {customTags.length === 0 ? (
              <span className="text-muted-foreground text-[11px]">No removable tags ignored yet.</span>
            ) : (
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-0.5">
                {customTags.map((ex) => (
                  <Badge key={ex.tag} variant="secondary" className="gap-1 pr-1 text-[11px] font-normal">
                    <span>#{ex.tag}</span>
                    <button
                      type="button"
                      onClick={() => void unignoreTravelTag(ex.tag)}
                      aria-label={`Remove #${ex.tag}`}
                      className="text-muted-foreground hover:text-foreground rounded-xs p-0.5 transition-colors"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5 border-t pt-2">
            <span className="text-muted-foreground flex items-center gap-1 text-[10px] font-medium tracking-wide uppercase">
              <Lock className="size-2.5" />
              <span>Built-in Structural ({builtInTags.length})</span>
            </span>
            <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto pr-0.5">
              {builtInTags.map((ex) => (
                <Badge key={ex.tag} variant="outline" className="text-muted-foreground text-[10px] font-normal">
                  #{ex.tag}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
