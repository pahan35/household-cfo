"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";

import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitMerge,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Tags,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { TagRenameExecuteResult, TagRenamePreviewResult, TagUsageItem } from "@/lib/schemas/tag-management";
import { normalizeBareTag, validateTagLanguage } from "@/lib/tag-language-guard";
import {
  executeTagRenameAction,
  listTagUsageAction,
  previewTagRenameAction,
} from "@/server/actions/tag-rename-actions";

export interface BulkTagRenameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFromTag?: string;
  onCompleted?: () => Promise<void> | void;
}

function extractErrorMessage(
  result: { serverError?: string; validationErrors?: unknown } | undefined,
  fallback: string,
): string {
  if (result?.serverError) return result.serverError;
  if (result?.validationErrors) return "Please check both source and target tag values";
  return fallback;
}

export function BulkTagRenameDialog({ open, onOpenChange, initialFromTag, onCompleted }: BulkTagRenameDialogProps) {
  const [tagUsage, setTagUsage] = useState<TagUsageItem[]>([]);
  const [isLoadingUsage, setIsLoadingUsage] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState("");

  const [fromTag, setFromTag] = useState("");
  const [toTag, setToTag] = useState("");

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [preview, setPreview] = useState<TagRenamePreviewResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [isExecuting, setIsExecuting] = useState(false);
  const [execResult, setExecResult] = useState<TagRenameExecuteResult | null>(null);

  const loadTagUsage = useCallback(async () => {
    setIsLoadingUsage(true);
    setUsageError(null);
    try {
      const res = await listTagUsageAction({});
      if (!res?.data) {
        setUsageError(extractErrorMessage(res, "Failed to load transaction tags"));
        return;
      }
      setTagUsage(res.data);
    } catch (err) {
      setUsageError(err instanceof Error ? err.message : "Failed to load transaction tags");
    } finally {
      setIsLoadingUsage(false);
    }
  }, []);

  const runPreview = useCallback(async (rawFrom: string, rawTo: string) => {
    const bareFrom = normalizeBareTag(rawFrom);
    const bareTo = normalizeBareTag(rawTo);
    if (!bareFrom || !bareTo || bareFrom === bareTo) return;

    setIsPreviewing(true);
    setPreviewError(null);
    setExecResult(null);
    try {
      const res = await previewTagRenameAction({ fromTag: bareFrom, toTag: bareTo });
      if (!res?.data) {
        const msg = extractErrorMessage(res, "Failed to preview tag rename");
        setPreviewError(msg);
        setPreview(null);
        return;
      }
      setPreview(res.data);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Failed to preview tag rename");
      setPreview(null);
    } finally {
      setIsPreviewing(false);
    }
  }, []);

  const handleOpenInit = useEffectEvent(() => {
    setTagFilter("");
    setPreview(null);
    setPreviewError(null);
    setExecResult(null);

    const bareInitial = initialFromTag ? normalizeBareTag(initialFromTag) : "";
    setFromTag(bareInitial);

    if (bareInitial) {
      const check = validateTagLanguage(bareInitial);
      const suggested = !check.valid && check.suggestion ? check.suggestion : "";
      setToTag(suggested);
      if (suggested) {
        void runPreview(bareInitial, suggested);
      }
    } else {
      setToTag("");
    }

    void loadTagUsage();
  });

  useEffect(() => {
    if (open) {
      handleOpenInit();
    }
  }, [open]);

  const nonEnglishQueue = useMemo(() => {
    return tagUsage.filter((item) => !item.validation.valid);
  }, [tagUsage]);

  const filteredUsage = useMemo(() => {
    const q = normalizeBareTag(tagFilter);
    if (!q) return tagUsage;
    return tagUsage.filter((item) => item.tag.includes(q));
  }, [tagUsage, tagFilter]);

  const bareFrom = normalizeBareTag(fromTag);
  const bareTo = normalizeBareTag(toTag);

  const toValidation = useMemo(() => {
    return bareTo ? validateTagLanguage(bareTo) : null;
  }, [bareTo]);

  const isSameTag = Boolean(bareFrom && bareTo && bareFrom === bareTo);
  const canPreviewOrExecute =
    Boolean(bareFrom) && Boolean(bareTo) && !isSameTag && Boolean(toValidation?.valid) && !isExecuting;

  const handleSelectPair = (nextFrom: string, nextTo?: string) => {
    setFromTag(nextFrom);
    setPreview(null);
    setPreviewError(null);
    setExecResult(null);
    if (nextTo) {
      setToTag(nextTo);
      void runPreview(nextFrom, nextTo);
    } else {
      const check = validateTagLanguage(nextFrom);
      if (!check.valid && check.suggestion) {
        setToTag(check.suggestion);
        void runPreview(nextFrom, check.suggestion);
      } else {
        setToTag("");
      }
    }
  };

  const handleExecute = async (retryTxIds?: string[]) => {
    if (!canPreviewOrExecute) return;

    setIsExecuting(true);
    try {
      const res = await executeTagRenameAction({
        fromTag: bareFrom,
        toTag: bareTo,
        ...(retryTxIds && retryTxIds.length > 0 ? { retryTxIds } : {}),
      });

      if (!res?.data) {
        toast.error(extractErrorMessage(res, "Failed to rename tag"));
        return;
      }

      const data = res.data;
      setExecResult(data);

      if (data.failedIds.length > 0) {
        toast.warning(
          `Updated ${data.updatedCount} of ${data.matchedCount} transactions; ${data.failedIds.length} failed.`,
        );
      } else {
        toast.success(`Renamed #${data.fromTag} to #${data.toTag} (${data.updatedCount} transactions)`);
      }

      if (data.updatedCount > 0 || data.cascadedDecisions > 0 || data.cascadedExclusions > 0) {
        await Promise.all([loadTagUsage(), onCompleted?.()]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to execute bulk tag rename");
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tags className="text-primary size-4" />
            <span>Manage &amp; Rename Tags</span>
          </DialogTitle>
          <DialogDescription>
            Rename or merge tags across your full synced transaction history and cascade changes to travel episodes.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* Non-English Cleanup Queue */}
          {nonEnglishQueue.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <Sparkles className="size-3.5 text-amber-500" />
                  <span>Non-English Cleanup Queue ({nonEnglishQueue.length})</span>
                </div>
                <span className="text-muted-foreground text-[11px]">Click to prefill rename</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {nonEnglishQueue.map((item) => (
                  <button
                    key={item.tag}
                    type="button"
                    disabled={isExecuting}
                    onClick={() => handleSelectPair(item.tag, item.validation.suggestion)}
                    className="bg-background hover:border-primary/50 hover:bg-primary/5 inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors disabled:opacity-50"
                  >
                    <span className="font-medium">#{item.tag}</span>
                    {item.validation.suggestion && (
                      <>
                        <ArrowRight className="text-muted-foreground size-3" />
                        <span className="text-primary font-medium">#{item.validation.suggestion}</span>
                      </>
                    )}
                    <Badge variant="secondary" className="ml-0.5 px-1 py-0 text-[10px]">
                      {item.count}
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* All Tags Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs font-medium">
                Existing tags across history ({tagUsage.length})
              </span>
              <div className="relative w-44">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2" />
                <Input
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  placeholder="Filter tags..."
                  aria-label="Filter tags"
                  className="h-7 pl-7 text-xs"
                />
              </div>
            </div>

            {isLoadingUsage && (
              <div className="text-muted-foreground flex h-24 items-center justify-center gap-2 rounded-md border text-xs">
                <Loader2 className="size-3.5 animate-spin" />
                <span>Scanning full transaction history...</span>
              </div>
            )}

            {!isLoadingUsage && usageError && (
              <div className="border-destructive/30 bg-destructive/10 text-destructive flex items-center justify-between rounded-md border p-2.5 text-xs">
                <span>{usageError}</span>
                <Button type="button" size="xs" variant="outline" onClick={() => void loadTagUsage()}>
                  Retry
                </Button>
              </div>
            )}

            {!isLoadingUsage && !usageError && (
              <ScrollArea className="h-28 rounded-md border p-2">
                {filteredUsage.length === 0 ? (
                  <p className="text-muted-foreground py-6 text-center text-xs">No matching tags found.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {filteredUsage.map((item) => {
                      const isSelected = bareFrom === item.tag;
                      return (
                        <button
                          key={item.tag}
                          type="button"
                          disabled={isExecuting}
                          onClick={() => handleSelectPair(item.tag)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                            isSelected
                              ? "border-primary bg-primary/10 text-primary font-semibold"
                              : "bg-background hover:bg-muted text-foreground"
                          }`}
                        >
                          <span>#{item.tag}</span>
                          <span className="text-muted-foreground text-[10px]">({item.count})</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            )}
          </div>

          {/* Rename / Merge Form */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            <div className="space-y-1">
              <label htmlFor="bulk-rename-from" className="text-muted-foreground text-xs font-medium">
                Source tag
              </label>
              <Input
                id="bulk-rename-from"
                value={fromTag}
                onChange={(e) => {
                  setFromTag(e.target.value);
                  setPreview(null);
                  setPreviewError(null);
                  setExecResult(null);
                }}
                placeholder="e.g. malediwy"
                disabled={isExecuting}
                className="h-8 text-xs"
              />
            </div>

            <div className="text-muted-foreground hidden pb-2 sm:flex">
              <ArrowRight className="size-4" />
            </div>

            <div className="space-y-1">
              <label htmlFor="bulk-rename-to" className="text-muted-foreground text-xs font-medium">
                Target English tag
              </label>
              <Input
                id="bulk-rename-to"
                value={toTag}
                onChange={(e) => {
                  setToTag(e.target.value);
                  setPreview(null);
                  setPreviewError(null);
                  setExecResult(null);
                }}
                placeholder="e.g. maldives"
                disabled={isExecuting}
                className="h-8 text-xs"
              />
            </div>
          </div>

          {/* Inline Validation / Same-tag Guard */}
          {isSameTag && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/10 text-destructive flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs"
            >
              <AlertCircle className="size-3.5 shrink-0" />
              <span>Target tag must differ from source tag.</span>
            </div>
          )}

          {toValidation && !toValidation.valid && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs"
            >
              <div className="flex items-center gap-1.5">
                <AlertCircle className="size-3.5 shrink-0" />
                <span>
                  {toValidation.reason === "diacritics"
                    ? "Target tag cannot contain Polish diacritics."
                    : "Target tag must be in English (accounting tags like #zus are exempt)."}
                </span>
              </div>
              {toValidation.suggestion && (
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    const suggestion = toValidation.suggestion ?? "";
                    setToTag(suggestion);
                    if (bareFrom && suggestion !== bareFrom) {
                      void runPreview(bareFrom, suggestion);
                    }
                  }}
                  className="h-6 gap-1 px-2 text-[11px]"
                >
                  <Sparkles className="size-3" />
                  <span>Use #{toValidation.suggestion}</span>
                </Button>
              )}
            </div>
          )}

          {/* Preview Results */}
          {previewError && (
            <div className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border p-2.5 text-xs">
              {previewError}
            </div>
          )}

          {preview && (
            <div className="bg-muted/30 flex flex-col gap-2 rounded-lg border p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium">
                  <span>
                    #{preview.fromTag} → #{preview.toTag}
                  </span>
                  {preview.isMerge && (
                    <Badge className="gap-1 bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300">
                      <GitMerge className="size-3" />
                      <span>Merge</span>
                    </Badge>
                  )}
                </div>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {preview.matchedCount} {preview.matchedCount === 1 ? "transaction" : "transactions"}
                </Badge>
              </div>

              {preview.earliestDate && preview.latestDate && (
                <p className="text-muted-foreground text-[11px]">
                  Date span: {preview.earliestDate} → {preview.latestDate}
                </p>
              )}

              {preview.isMerge && (
                <p className="text-muted-foreground text-[11px]">
                  #{preview.toTag} already exists in your ledger.
                  {preview.alreadyHasTargetCount > 0
                    ? ` ${preview.alreadyHasTargetCount} transaction(s) already have both tags and will be deduplicated automatically.`
                    : " Existing tags will be preserved without duplicates."}
                </p>
              )}

              {preview.matchedCount === 0 && (
                <p className="text-muted-foreground text-[11px]">
                  No active transactions currently have #{preview.fromTag}. Executing will still cascade to any travel
                  episode config entries.
                </p>
              )}
            </div>
          )}

          {/* Execution Result & Partial-Failure Retry */}
          {execResult && (
            <div
              className={`flex flex-col gap-2 rounded-lg border p-3 text-xs ${
                execResult.failedIds.length > 0
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-emerald-500/30 bg-emerald-500/10"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-medium">
                  {execResult.failedIds.length > 0 ? (
                    <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>
                    Updated {execResult.updatedCount} of {execResult.matchedCount} transactions
                  </span>
                </div>
                {(execResult.cascadedDecisions > 0 || execResult.cascadedExclusions > 0) && (
                  <span className="text-muted-foreground text-[11px]">
                    Config cascade: {execResult.cascadedDecisions} trip(s), {execResult.cascadedExclusions} exclusion(s)
                  </span>
                )}
              </div>

              {execResult.failedIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-amber-800 dark:text-amber-300">
                    {execResult.failedIds.length} transaction(s) failed upstream update.
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    disabled={isExecuting}
                    onClick={() => void handleExecute(execResult.failedIds)}
                    className="h-7 gap-1.5 text-xs"
                  >
                    {isExecuting ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}
                    <span>Retry Failed ({execResult.failedIds.length})</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isExecuting}>
            Close
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!canPreviewOrExecute || isPreviewing}
            onClick={() => void runPreview(bareFrom, bareTo)}
          >
            {isPreviewing && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            <span>Preview</span>
          </Button>
          <Button type="button" disabled={!canPreviewOrExecute} onClick={() => void handleExecute()}>
            {isExecuting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            <span>{preview?.isMerge ? "Merge Tags" : "Rename Tag"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
