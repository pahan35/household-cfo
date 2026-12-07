"use client";

import { useMemo, useState } from "react";

import { format } from "date-fns";
import {
  Ban,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Link as LinkIcon,
  Loader2,
  Music,
  Palmtree,
  Pencil,
  Plane,
  Sparkles,
  Tag,
  Tags,
  Ticket,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { TravelConfig } from "@/lib/schemas/travel-config";

import { BulkTagRenameDialog } from "../../_components/bulk-tag-rename-dialog";
import { formatMoney } from "../../_components/external-provider-data";
import { revalidateExternalProviderQueries } from "../../_components/external-provider-query-cache";
import {
  type ConcertEvent,
  detectConcertEvents,
  detectTravelEpisodeTiers,
  getConvertedTransactionAmount,
  getTransactionDate,
  normalizeLifestyleTag,
  type TravelEpisode,
} from "../../_components/lifestyle-transforms";
import { MoneyValue } from "../../_components/money-value";
import { SectionShell } from "../../_components/section-shell";
import {
  confirmTravelEpisode,
  dismissTravelCandidate,
  dismissTravelEpisode,
  ignoreTravelTag,
  revalidateTravelConfig,
  useTravelConfigQuery,
} from "../../_components/use-travel-config-query";
import { useLifestyleData } from "../use-lifestyle-data";
import { IgnoredTagsPopover } from "./_components/ignored-tags-popover";
import { TravelBookendAssistant } from "./travel-bookend-assistant";

interface TripsConcertsDashboardProps {
  initialTravelConfig?: TravelConfig;
}

function formatForeignSubtotals(subtotals: TravelEpisode["foreignCurrencySubtotals"]): string | null {
  if (subtotals.length === 0) return null;
  return `orig. ${subtotals.map((s) => formatMoney(s.amount, s.currency)).join(" + ")}`;
}

export function TripsConcertsDashboard({ initialTravelConfig }: TripsConcertsDashboardProps) {
  const { categoryMap, currencies, transactions, defaultCurrency, refresh, updateTxTags } = useLifestyleData();
  const { data: travelConfig } = useTravelConfigQuery(initialTravelConfig);

  // Selected candidates for linking: Map of episodeId -> Array of txId
  const [selectedCandidates, setSelectedCandidates] = useState<Record<string, string[]>>({});
  const [isLinking, setIsLinking] = useState<string | null>(null);
  const [syncingBookendId, setSyncingBookendId] = useState<string | null>(null);

  // Expanded episodes (shared across confirmed and suggested)
  const [expandedEpisodeId, setExpandedEpisodeId] = useState<string | null>(null);

  // Concert view mode: direct vs allocated overhead
  const [concertViewMode, setConcertViewMode] = useState<Record<string, "direct" | "overhead">>({});

  // Travel Bookend Assistant drawer/action card open state
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  // Bulk Tag Rename dialog state
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [renameInitialTag, setRenameInitialTag] = useState<string | undefined>(undefined);

  const openRenameDialog = (tag?: string) => {
    setRenameInitialTag(tag);
    setRenameDialogOpen(true);
  };

  // Detect tiered travel episodes
  const { confirmed: confirmedEpisodes, suggested: suggestedEpisodes } = useMemo(() => {
    return detectTravelEpisodeTiers({
      transactions,
      categories: categoryMap,
      currencies,
      defaultCurrency,
      travelConfig,
    });
  }, [transactions, categoryMap, currencies, defaultCurrency, travelConfig]);

  // Detect concert events against confirmed episodes only
  const concerts: ConcertEvent[] = useMemo(() => {
    return detectConcertEvents({
      transactions,
      episodes: confirmedEpisodes,
      categories: categoryMap,
      currencies,
      defaultCurrency,
    });
  }, [transactions, confirmedEpisodes, categoryMap, currencies, defaultCurrency]);

  // KPI Summary strictly from confirmed episodes
  const kpis = useMemo(() => {
    const totalTravelCost = confirmedEpisodes.reduce((acc, ep) => acc + ep.totalCost, 0);
    const totalConcertDirect = concerts.reduce((acc, c) => acc + c.directCost, 0);
    const totalUntaggedCandidates = confirmedEpisodes.reduce((acc, ep) => acc + ep.untaggedCandidates.length, 0);

    return {
      totalTravelCost,
      episodesCount: confirmedEpisodes.length,
      suggestedCount: suggestedEpisodes.length,
      totalConcertDirect,
      concertsCount: concerts.length,
      totalUntaggedCandidates,
    };
  }, [confirmedEpisodes, suggestedEpisodes.length, concerts]);

  const toggleCandidateSelection = (episodeId: string, txId: string) => {
    setSelectedCandidates((prev) => {
      const current = prev[episodeId] ?? [];
      const updated = current.includes(txId) ? current.filter((id) => id !== txId) : [...current, txId];
      return { ...prev, [episodeId]: updated };
    });
  };

  const handleLinkCandidates = async (episode: TravelEpisode) => {
    const candidateIds = selectedCandidates[episode.id] ?? [];
    if (candidateIds.length === 0) return;

    setIsLinking(episode.id);
    try {
      const candidatesToLink = episode.untaggedCandidates.filter((c) => candidateIds.includes(c.transaction.id));

      for (const candidate of candidatesToLink) {
        const tx = candidate.transaction;
        const existingTags = Array.isArray(tx.tags) ? tx.tags.filter((t): t is string => typeof t === "string") : [];
        const newTags = Array.from(new Set([...existingTags, episode.destinationTag]));
        await updateTxTags(tx, newTags);
      }

      setSelectedCandidates((prev) => ({ ...prev, [episode.id]: [] }));
    } finally {
      setIsLinking(null);
    }
  };

  const handleSyncBookendsUpstream = async (episode: TravelEpisode) => {
    if (episode.onSiteTransactions.length === 0) return;

    setSyncingBookendId(episode.id);
    try {
      const firstTx = episode.onSiteTransactions[0];
      const lastTx = episode.onSiteTransactions[episode.onSiteTransactions.length - 1];

      const mergeTags = (existing: unknown, additions: string[]): string[] => {
        const cleanExisting = Array.isArray(existing)
          ? existing.filter((t): t is string => typeof t === "string").map(normalizeLifestyleTag)
          : [];
        return Array.from(new Set([...cleanExisting, ...additions]));
      };

      if (firstTx.id === lastTx.id) {
        await updateTxTags(firstTx, mergeTags(firstTx.tags, ["travel", "end-travel"]));
      } else {
        await updateTxTags(firstTx, mergeTags(firstTx.tags, ["travel"]));
        await updateTxTags(lastTx, mergeTags(lastTx.tags, ["end-travel"]));
      }

      toast.success(`Synced #travel / #end-travel bookends upstream for ${episode.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sync #travel tags upstream");
    } finally {
      setSyncingBookendId(null);
    }
  };

  const renderTransactionList = (
    txs: TravelEpisode["preBookingTransactions"],
    emptyLabel: string,
    fallbackName: string,
  ) => {
    if (txs.length === 0) {
      return <span className="text-muted-foreground">{emptyLabel}</span>;
    }

    return (
      <div className="flex max-h-48 flex-col divide-y overflow-y-auto">
        {txs.map((tx) => {
          const converted = getConvertedTransactionAmount(tx, defaultCurrency, currencies, categoryMap);
          return (
            <div key={tx.id} className="flex justify-between gap-2 py-1.5">
              <div className="flex flex-col truncate pr-2">
                <span className="text-foreground truncate font-medium">{tx.destinationName ?? fallbackName}</span>
                <span className="text-muted-foreground text-[10px]">
                  {format(getTransactionDate(tx), "yyyy-MM-dd")}
                  {tx.comment && ` • ${tx.comment}`}
                </span>
              </div>
              <MoneyValue
                amount={converted.nativeAmount}
                currency={converted.currency}
                convertedAmount={converted.convertedAmount}
                reportingCurrency={defaultCurrency}
                currencies={currencies}
                mode="rollup"
                size="sm"
              />
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="bg-card rounded-lg border p-3 shadow-xs">
          <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Plane className="size-3.5 text-sky-500" />
            <span>Total Travel TCO</span>
          </div>
          <div className="text-foreground mt-1 font-mono text-lg font-bold">
            {formatMoney(kpis.totalTravelCost, defaultCurrency)}
          </div>
          <span className="text-muted-foreground text-[10px]">{kpis.episodesCount} confirmed episodes</span>
        </div>

        <div className="bg-card rounded-lg border p-3 shadow-xs">
          <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Palmtree className="size-3.5 text-emerald-500" />
            <span>Travel Episodes</span>
          </div>
          <div className="text-foreground mt-1 font-mono text-lg font-bold">{kpis.episodesCount}</div>
          <span className="text-muted-foreground text-[10px]">
            {kpis.suggestedCount > 0 ? `${kpis.suggestedCount} suggested awaiting review` : "Bookended & confirmed"}
          </span>
        </div>

        <div className="bg-card rounded-lg border p-3 shadow-xs">
          <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Music className="size-3.5 text-purple-500" />
            <span>Concert Direct Cost</span>
          </div>
          <div className="text-foreground mt-1 font-mono text-lg font-bold">
            {formatMoney(kpis.totalConcertDirect, defaultCurrency)}
          </div>
          <span className="text-muted-foreground text-[10px]">{kpis.concertsCount} concert events</span>
        </div>

        <div className="bg-card rounded-lg border p-3 shadow-xs">
          <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Sparkles className="size-3.5 text-amber-500" />
            <span>Untagged Candidates</span>
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-amber-600 dark:text-amber-400">
            {kpis.totalUntaggedCandidates}
          </div>
          <span className="text-muted-foreground text-[10px]">Inside confirmed trip windows</span>
        </div>
      </div>

      {/* 2. Confirmed Travel Episodes Section */}
      <SectionShell
        title="Confirmed Travel Episodes"
        description="Trips bounded by #travel/#end-travel or confirmed decisions, with 300-day pre-booking attribution"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <IgnoredTagsPopover tagExclusions={travelConfig?.tagExclusions ?? []} />
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => openRenameDialog()}
              className="h-7 gap-1.5 text-xs font-medium"
            >
              <Tags className="text-muted-foreground size-3.5" />
              <span>Manage Tags</span>
            </Button>
            <Button
              type="button"
              variant={isAssistantOpen ? "secondary" : "outline"}
              size="xs"
              onClick={() => setIsAssistantOpen((prev) => !prev)}
              className="h-7 gap-1.5 text-xs font-medium"
            >
              <Compass className="text-primary size-3.5" />
              <span>{isAssistantOpen ? "Close Assistant" : "Bookend Assistant"}</span>
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {isAssistantOpen && <TravelBookendAssistant />}

          {confirmedEpisodes.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border p-8 text-center text-xs">
              <p>
                No confirmed travel episodes yet. Tag trip transactions with #travel, #end-travel, or your destination
                tags (e.g. #austria, #maldives), or confirm a suggested cluster below.
              </p>
              {!isAssistantOpen && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setIsAssistantOpen(true)}
                  className="mt-3 gap-1.5"
                >
                  <Compass className="text-primary size-3.5" />
                  <span>Open Travel Bookend Assistant</span>
                </Button>
              )}
            </div>
          ) : (
            confirmedEpisodes.map((episode) => {
              const isExpanded = expandedEpisodeId === episode.id;
              const episodeSelected = selectedCandidates[episode.id] ?? [];
              const foreignRollupText = formatForeignSubtotals(episode.foreignCurrencySubtotals);

              return (
                <div
                  key={episode.id}
                  className="bg-card flex flex-col rounded-lg border transition-shadow hover:shadow-xs"
                >
                  {/* Episode Card Header */}
                  <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                        <Plane className="size-4" />
                      </div>
                      <div className="flex flex-col">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-foreground text-sm font-semibold">{episode.name}</span>
                          <div className="inline-flex items-center gap-0.5">
                            <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                              #{episode.destinationTag}
                            </Badge>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => openRenameDialog(episode.destinationTag)}
                              aria-label={`Rename #${episode.destinationTag}`}
                              title={`Rename #${episode.destinationTag}`}
                              className="text-muted-foreground hover:text-foreground size-5 p-0"
                            >
                              <Pencil className="size-2.5" />
                            </Button>
                          </div>
                          <Badge
                            variant="outline"
                            className={
                              episode.hasExplicitBookend
                                ? "border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0 text-[10px] text-emerald-700 dark:text-emerald-300"
                                : "border-sky-500/30 bg-sky-500/10 px-1.5 py-0 text-[10px] text-sky-700 dark:text-sky-300"
                            }
                          >
                            {episode.hasExplicitBookend ? "Bookended" : "Confirmed"}
                          </Badge>
                          {episode.untaggedCandidates.length > 0 && (
                            <Badge className="bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300">
                              {episode.untaggedCandidates.length} untagged to review
                            </Badge>
                          )}
                        </div>
                        <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                          <Calendar className="size-3" />
                          <span>
                            {episode.startDate} → {episode.endDate}
                          </span>
                          <span>•</span>
                          <span>{episode.transactionCount} confirmed transactions</span>
                          {!episode.hasExplicitBookend && episode.onSiteTransactions.length > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={syncingBookendId === episode.id}
                              onClick={() => void handleSyncBookendsUpstream(episode)}
                              className="h-5 gap-1 px-1.5 text-[10px] text-sky-700 hover:text-sky-800 dark:text-sky-300"
                            >
                              {syncingBookendId === episode.id ? (
                                <Loader2 className="size-2.5 animate-spin" />
                              ) : (
                                <Tag className="size-2.5" />
                              )}
                              <span>Tag #travel upstream</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      {/* Cost breakdown */}
                      <div className="grid grid-cols-3 gap-3 text-right">
                        <div>
                          <span className="text-muted-foreground block text-[10px]">Pre-booking</span>
                          <span className="text-foreground font-mono text-xs font-semibold">
                            {formatMoney(episode.preBookingTotal, defaultCurrency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[10px]">On-site</span>
                          <span className="text-foreground font-mono text-xs font-semibold">
                            {formatMoney(episode.onSiteTotal, defaultCurrency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[10px]">Total TCO</span>
                          <span className="text-foreground font-mono text-sm font-bold">
                            {formatMoney(episode.totalCost, defaultCurrency)}
                          </span>
                          {foreignRollupText && (
                            <span className="text-muted-foreground block font-mono text-[10px]">
                              {foreignRollupText}
                            </span>
                          )}
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setExpandedEpisodeId(isExpanded ? null : episode.id)}
                        className="size-8 p-0"
                        aria-label={isExpanded ? `Collapse ${episode.name}` : `Expand ${episode.name}`}
                      >
                        {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                      </Button>
                    </div>
                  </div>

                  {/* Expanded Details: Pre-booking, On-site, and Untagged Window Review Checklist */}
                  {isExpanded && (
                    <div className="bg-muted/20 flex flex-col gap-4 border-t p-4 text-xs">
                      {/* Untagged In-Window Review Checklist */}
                      {episode.untaggedCandidates.length > 0 && (
                        <div className="flex flex-col gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                              <Sparkles className="size-3.5 text-amber-500" />
                              <span>
                                Untagged Transactions in Trip Window ({episode.startDate} → {episode.endDate})
                              </span>
                            </div>
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => void handleLinkCandidates(episode)}
                              disabled={episodeSelected.length === 0 || isLinking === episode.id}
                              className="h-7 gap-1.5 text-xs"
                            >
                              <LinkIcon className="size-3" />
                              <span>
                                {isLinking === episode.id
                                  ? "Linking..."
                                  : `Link Selected (${episodeSelected.length}) to #${episode.destinationTag}`}
                              </span>
                            </Button>
                          </div>

                          <div className="bg-background/80 flex flex-col divide-y divide-amber-500/20 rounded border border-amber-500/20">
                            {episode.untaggedCandidates.map((candidate) => {
                              const tx = candidate.transaction;
                              const isChecked = episodeSelected.includes(tx.id);
                              const txDate = format(getTransactionDate(tx), "yyyy-MM-dd");
                              const converted = getConvertedTransactionAmount(
                                tx,
                                defaultCurrency,
                                currencies,
                                categoryMap,
                              );

                              return (
                                <div key={tx.id} className="flex items-center justify-between gap-2 p-2 text-xs">
                                  <div className="flex items-center gap-2.5">
                                    <Checkbox
                                      checked={isChecked}
                                      onCheckedChange={() => toggleCandidateSelection(episode.id, tx.id)}
                                    />
                                    <div className="flex flex-col">
                                      <div className="text-foreground flex items-center gap-1.5 font-medium">
                                        <span>{tx.destinationName ?? "Expense"}</span>
                                        {tx.comment && (
                                          <span className="text-muted-foreground font-normal">({tx.comment})</span>
                                        )}
                                      </div>
                                      <span className="text-muted-foreground text-[10px]">
                                        {txDate} • {candidate.reason}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 font-mono">
                                    <MoneyValue
                                      amount={converted.nativeAmount}
                                      currency={converted.currency}
                                      convertedAmount={candidate.convertedAmount}
                                      reportingCurrency={defaultCurrency}
                                      currencies={currencies}
                                      mode="rollup"
                                      size="sm"
                                    />
                                    <Badge variant="outline" className="text-[10px]">
                                      {candidate.confidenceScore}% match
                                    </Badge>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="xs"
                                      title="Dismiss from this trip checklist"
                                      aria-label={`Dismiss ${tx.destinationName ?? tx.id}`}
                                      onClick={() => {
                                        setSelectedCandidates((prev) => ({
                                          ...prev,
                                          [episode.id]: (prev[episode.id] ?? []).filter((id) => id !== tx.id),
                                        }));
                                        void dismissTravelCandidate({
                                          decisionId: episode.decisionId,
                                          destinationTag: episode.destinationTag,
                                          startDate: episode.startDate,
                                          endDate: episode.endDate,
                                          displayName: episode.name,
                                          txId: tx.id,
                                        });
                                      }}
                                      className="text-muted-foreground hover:text-foreground size-6 p-0"
                                    >
                                      <X className="size-3.5" />
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Confirmed Transactions Summary */}
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="bg-background flex flex-col gap-2 rounded-lg border p-3">
                          <span className="text-muted-foreground text-xs font-semibold">
                            Pre-trip Bookings ({episode.preBookingTransactions.length})
                          </span>
                          {renderTransactionList(
                            episode.preBookingTransactions,
                            "No pre-bookings tagged for this episode",
                            "Booking",
                          )}
                        </div>

                        <div className="bg-background flex flex-col gap-2 rounded-lg border p-3">
                          <span className="text-muted-foreground text-xs font-semibold">
                            On-site Spend ({episode.onSiteTransactions.length})
                          </span>
                          {renderTransactionList(episode.onSiteTransactions, "No on-site transactions", "Expense")}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SectionShell>

      {/* 3. Suggested Travel Episodes Review Tray */}
      {suggestedEpisodes.length > 0 && (
        <SectionShell
          title={`Suggested Travel Episodes (${suggestedEpisodes.length})`}
          description="Un-bookended multi-day clusters detected heuristically — confirm to include in KPI totals and untagged discovery"
        >
          <div className="flex flex-col gap-3">
            {suggestedEpisodes.map((episode) => {
              const isExpanded = expandedEpisodeId === episode.id;
              const foreignRollupText = formatForeignSubtotals(episode.foreignCurrencySubtotals);

              return (
                <div
                  key={episode.id}
                  className="bg-card flex flex-col rounded-lg border border-dashed transition-shadow hover:shadow-xs"
                >
                  <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Sparkles className="size-4" />
                      </div>
                      <div className="flex flex-col">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-foreground text-sm font-semibold">{episode.name}</span>
                          <div className="inline-flex items-center gap-0.5">
                            <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                              #{episode.destinationTag}
                            </Badge>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => openRenameDialog(episode.destinationTag)}
                              aria-label={`Rename #${episode.destinationTag}`}
                              title={`Rename #${episode.destinationTag}`}
                              className="text-muted-foreground hover:text-foreground size-5 p-0"
                            >
                              <Pencil className="size-2.5" />
                            </Button>
                          </div>
                          <Badge className="bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300">
                            Suggested
                          </Badge>
                        </div>
                        <div className="text-muted-foreground mt-0.5 flex items-center gap-2 text-xs">
                          <Calendar className="size-3" />
                          <span>
                            {episode.startDate} → {episode.endDate}
                          </span>
                          <span>•</span>
                          <span>{episode.transactionCount} tagged transactions</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <div className="text-right">
                        <span className="text-foreground block font-mono text-sm font-bold">
                          {formatMoney(episode.totalCost, defaultCurrency)}
                        </span>
                        {foreignRollupText && (
                          <span className="text-muted-foreground block font-mono text-[10px]">{foreignRollupText}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="xs"
                          variant="default"
                          onClick={() =>
                            void confirmTravelEpisode({
                              destinationTag: episode.destinationTag,
                              startDate: episode.startDate,
                              endDate: episode.endDate,
                              displayName: episode.name,
                            })
                          }
                          className="h-7 gap-1 text-xs"
                        >
                          <Check className="size-3.5" />
                          <span>Confirm Trip</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            void dismissTravelEpisode({
                              destinationTag: episode.destinationTag,
                              startDate: episode.startDate,
                              endDate: episode.endDate,
                              displayName: episode.name,
                            })
                          }
                          className="h-7 gap-1 text-xs"
                        >
                          <X className="size-3.5" />
                          <span>Dismiss</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            void ignoreTravelTag({
                              tag: episode.destinationTag,
                              category: "manual",
                            })
                          }
                          className="text-muted-foreground hover:text-foreground h-7 gap-1 text-xs"
                        >
                          <Ban className="size-3" />
                          <span>Ignore #{episode.destinationTag}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setExpandedEpisodeId(isExpanded ? null : episode.id)}
                          className="size-7 p-0"
                          aria-label={isExpanded ? `Collapse ${episode.name}` : `Inspect ${episode.name}`}
                        >
                          {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="bg-muted/20 grid grid-cols-1 gap-4 border-t p-4 text-xs md:grid-cols-2">
                      <div className="bg-background flex flex-col gap-2 rounded-lg border p-3">
                        <span className="text-muted-foreground text-xs font-semibold">
                          Pre-trip Bookings ({episode.preBookingTransactions.length})
                        </span>
                        {renderTransactionList(episode.preBookingTransactions, "No pre-bookings detected", "Booking")}
                      </div>
                      <div className="bg-background flex flex-col gap-2 rounded-lg border p-3">
                        <span className="text-muted-foreground text-xs font-semibold">
                          On-site Spend ({episode.onSiteTransactions.length})
                        </span>
                        {renderTransactionList(episode.onSiteTransactions, "No on-site transactions", "Expense")}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionShell>
      )}

      {/* 4. Concert Events Section */}
      <SectionShell
        title="Concert Events &amp; Overlap Costing"
        description="Ticket clustering, local vs. trip classification, and Direct vs. Allocated Trip Overhead views"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {concerts.length === 0 ? (
            <div className="text-muted-foreground col-span-full rounded-lg border p-8 text-center text-xs">
              No concert transactions found. Tag concert tickets and expenses with #concert and an artist tag (e.g.
              #coldplay, #taylorswift).
            </div>
          ) : (
            concerts.map((concert) => {
              const viewMode = concertViewMode[concert.id] ?? "direct";
              const isOverhead = viewMode === "overhead";

              return (
                <div key={concert.id} className="bg-card flex flex-col justify-between rounded-lg border p-4 shadow-xs">
                  <div>
                    {/* Concert Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex size-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
                          <Ticket className="size-4" />
                        </div>
                        <div>
                          <span className="text-foreground text-sm font-semibold">{concert.displayName}</span>
                          <span className="text-muted-foreground block text-[11px]">{concert.concertDate}</span>
                        </div>
                      </div>

                      {/* Type Badge */}
                      {concert.type === "concert-in-travel" && (
                        <Badge className="bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300">Inside Trip</Badge>
                      )}
                      {concert.type === "trip" && (
                        <Badge className="bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300">
                          Concert Trip
                        </Badge>
                      )}
                      {concert.type !== "concert-in-travel" && concert.type !== "trip" && (
                        <Badge variant="outline" className="text-[10px]">
                          Local Event
                        </Badge>
                      )}
                    </div>

                    {/* Cost Metrics */}
                    <div className="bg-muted/30 mt-4 flex flex-col gap-2 rounded-lg border p-2.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Tickets ({concert.ticketCount}):</span>
                        <span className="text-foreground font-mono font-semibold">
                          {formatMoney(concert.ticketTotal, defaultCurrency)}
                        </span>
                      </div>
                      {concert.onSiteTotal > 0 && (
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Concert Day Spend:</span>
                          <span className="text-foreground font-mono font-semibold">
                            {formatMoney(concert.onSiteTotal, defaultCurrency)}
                          </span>
                        </div>
                      )}
                      {concert.allocatedTripOverhead > 0 && isOverhead && (
                        <div className="flex justify-between text-xs text-sky-600 dark:text-sky-400">
                          <span>Allocated Trip Overhead:</span>
                          <span className="font-mono font-semibold">
                            +{formatMoney(concert.allocatedTripOverhead, defaultCurrency)}
                          </span>
                        </div>
                      )}

                      <div className="mt-1 flex items-baseline justify-between border-t pt-1.5">
                        <span className="text-foreground text-xs font-medium">
                          {isOverhead ? "Total TCO (w/ Overhead):" : "Direct Concert Cost:"}
                        </span>
                        <span className="text-foreground font-mono text-base font-bold">
                          {formatMoney(
                            isOverhead ? concert.totalCostWithOverhead : concert.directCost,
                            defaultCurrency,
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Direct vs Overhead Toggle */}
                  {concert.allocatedTripOverhead > 0 && (
                    <div className="mt-3 flex items-center justify-between border-t pt-2">
                      <span className="text-muted-foreground text-[10px]">Trip Overhead View:</span>
                      <div className="bg-muted/60 inline-flex rounded-md border p-0.5 text-[10px] font-medium">
                        <button
                          type="button"
                          onClick={() => setConcertViewMode((prev) => ({ ...prev, [concert.id]: "direct" }))}
                          className={`rounded px-1.5 py-0.5 transition-colors ${
                            !isOverhead ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                          }`}
                        >
                          Direct Only
                        </button>
                        <button
                          type="button"
                          onClick={() => setConcertViewMode((prev) => ({ ...prev, [concert.id]: "overhead" }))}
                          className={`rounded px-1.5 py-0.5 transition-colors ${
                            isOverhead ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                          }`}
                        >
                          With Overhead
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SectionShell>

      <BulkTagRenameDialog
        open={renameDialogOpen}
        onOpenChange={setRenameDialogOpen}
        initialFromTag={renameInitialTag}
        onCompleted={async () => {
          await Promise.all([refresh(), revalidateExternalProviderQueries(), revalidateTravelConfig()]);
        }}
      />
    </div>
  );
}
