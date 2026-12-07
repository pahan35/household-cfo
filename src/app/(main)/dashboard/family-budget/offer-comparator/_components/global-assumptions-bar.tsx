"use client";

import { useState } from "react";

import { Download, RotateCcw, Sliders, Upload } from "lucide-react";

import { CloudSyncBadge } from "@/components/cloud-sync-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import type { CloudSyncStatus, ConflictRecord, ConflictResolutionChoice } from "@/lib/cloud-sync-reconciler";

import { formatMoney } from "../../_components/external-provider-data";
import { resolveEffectiveFxRate } from "./compensation-engine";
import type { ComparatorGlobalConfig, OfferTrack } from "./offer-types";

export interface GlobalAssumptionsBarProps {
  config: ComparatorGlobalConfig;
  onChange: (updated: ComparatorGlobalConfig) => void;
  liveRates?: Record<string, number>;
  onExportJson?: () => void;
  onImportJson?: () => void;
  onResetDefaults?: () => void;
  syncStatus?: CloudSyncStatus;
  conflicts?: ConflictRecord<OfferTrack>[];
  activeConflict?: ConflictRecord<OfferTrack> | null;
  onResolveConflict?: (entityId: string, choice: ConflictResolutionChoice) => Promise<void> | void;
  lastSyncedAt?: Date | null;
}

export function GlobalAssumptionsBar({
  config,
  onChange,
  liveRates = {},
  onExportJson,
  onImportJson,
  onResetDefaults,
  syncStatus,
  conflicts = [],
  activeConflict,
  onResolveConflict,
  lastSyncedAt,
}: GlobalAssumptionsBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const usdFx = resolveEffectiveFxRate("USD", config, liveRates);
  const eurFx = resolveEffectiveFxRate("EUR", config, liveRates);

  const targetNetTotalPln = (config.targetMonthlyExpensePln || 0) + (config.targetMonthlySavingsPln || 0);

  const handleExpenseChange = (val: number) => {
    onChange({ ...config, targetMonthlyExpensePln: Math.max(0, val) });
  };

  const handleSavingsChange = (val: number) => {
    onChange({ ...config, targetMonthlySavingsPln: Math.max(0, val) });
  };

  const handleUsdBufferChange = (val: number[]) => {
    const buffer = (val[0] ?? 5) / 100;
    onChange({
      ...config,
      fxPessimisticBufferPct: {
        ...config.fxPessimisticBufferPct,
        USD: buffer,
      },
    });
  };

  const handleEurBufferChange = (val: number[]) => {
    const buffer = (val[0] ?? 3) / 100;
    onChange({
      ...config,
      fxPessimisticBufferPct: {
        ...config.fxPessimisticBufferPct,
        EUR: buffer,
      },
    });
  };

  const handleYearProjectionChange = (year: 1 | 2 | 3) => {
    onChange({ ...config, activeYearProjection: year });
  };

  return (
    <Card className="bg-card/60 border shadow-xs backdrop-blur-xs">
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          {/* Top Row: Target Net Inputs & Key Metric Badges */}
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-4">
              {/* Monthly Expense Baseline */}
              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-[11px] font-medium">
                  ExternalProvider Living Expense Baseline
                </Label>
                <div className="relative w-36">
                  <Input
                    type="number"
                    value={config.targetMonthlyExpensePln || ""}
                    onChange={(e) => handleExpenseChange(parseFloat(e.target.value) || 0)}
                    className="h-8 pr-9 font-mono text-xs"
                    step="500"
                  />
                  <span className="text-muted-foreground absolute top-2 right-2.5 text-[10px]">PLN</span>
                </div>
              </div>

              {/* Monthly Savings Goal */}
              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-[11px] font-medium">Monthly Savings Goal</Label>
                <div className="relative w-36">
                  <Input
                    type="number"
                    value={config.targetMonthlySavingsPln || ""}
                    onChange={(e) => handleSavingsChange(parseFloat(e.target.value) || 0)}
                    className="h-8 pr-9 font-mono text-xs"
                    step="500"
                  />
                  <span className="text-muted-foreground absolute top-2 right-2.5 text-[10px]">PLN</span>
                </div>
              </div>

              {/* Total Target Net Metric Pill */}
              <div className="bg-primary/5 flex flex-col justify-center rounded-lg border px-3 py-1.5">
                <span className="text-primary text-[10px] font-medium">Target Net Cashflow</span>
                <span className="text-foreground font-mono text-base font-bold">
                  {formatMoney(targetNetTotalPln, "PLN")} / mo
                </span>
              </div>

              {/* Multi-Year Horizon Projection Switcher */}
              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-[11px] font-medium">Tax Horizon Projection</Label>
                <div className="bg-muted/30 flex items-center rounded-md border p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => handleYearProjectionChange(1)}
                    className={`rounded px-2.5 py-1 font-medium transition-colors ${
                      config.activeYearProjection === 1
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Year 1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleYearProjectionChange(2)}
                    className={`rounded px-2.5 py-1 font-medium transition-colors ${
                      config.activeYearProjection === 2
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Year 2 (ZUS Jump)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleYearProjectionChange(3)}
                    className={`rounded px-2.5 py-1 font-medium transition-colors ${
                      config.activeYearProjection === 3
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Year 3 (+7% Infl)
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Actions (Backup, Advanced Toggle, Cloud Sync) */}
            <div className="flex items-center gap-2">
              <CloudSyncBadge
                status={syncStatus ?? "synced"}
                conflicts={conflicts}
                activeConflict={activeConflict}
                onResolveConflict={onResolveConflict}
                lastSyncedAt={lastSyncedAt}
              />

              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="h-8 gap-1.5 text-xs"
              >
                <Sliders className="size-3.5" />
                <span>{showAdvanced ? "Hide FX & Rates" : "FX & Buffers"}</span>
              </Button>

              {onExportJson && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onExportJson}
                  className="h-8 gap-1 text-xs"
                  title="Export comparator backup as JSON"
                >
                  <Download className="size-3.5" />
                  <span className="hidden sm:inline">Export</span>
                </Button>
              )}

              {onImportJson && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onImportJson}
                  className="h-8 gap-1 text-xs"
                  title="Import comparator backup from JSON"
                >
                  <Upload className="size-3.5" />
                  <span className="hidden sm:inline">Import</span>
                </Button>
              )}

              {onResetDefaults && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onResetDefaults}
                  className="text-muted-foreground hover:text-foreground h-8 px-2"
                  title="Reset to default starter tracks"
                >
                  <RotateCcw className="size-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Collapsible FX Stress-Test Bar */}
          {showAdvanced && (
            <div className="bg-muted/20 grid grid-cols-1 gap-4 rounded-lg border p-3 pt-3.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {/* USD Buffer Slider */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-medium">USD/PLN Rate &amp; Buffer:</span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    Base: {usdFx.baseRate.toFixed(2)} → Eff: {usdFx.effectiveRate.toFixed(2)} PLN
                  </Badge>
                </div>
                <div className="flex items-center gap-3">
                  <Slider
                    value={[Math.round(config.fxPessimisticBufferPct.USD * 100)]}
                    min={-15}
                    max={15}
                    step={1}
                    onValueChange={handleUsdBufferChange}
                    className="flex-1"
                  />
                  <span className="text-muted-foreground w-12 text-right font-mono font-medium">
                    {Math.round(config.fxPessimisticBufferPct.USD * 100)}%
                  </span>
                </div>
                <span className="text-muted-foreground text-[10px]">
                  Pessimistic buffer protects against dollar volatility.
                </span>
              </div>

              {/* EUR Buffer Slider */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-medium">EUR/PLN Rate &amp; Buffer:</span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    Base: {eurFx.baseRate.toFixed(2)} → Eff: {eurFx.effectiveRate.toFixed(2)} PLN
                  </Badge>
                </div>
                <div className="flex items-center gap-3">
                  <Slider
                    value={[Math.round(config.fxPessimisticBufferPct.EUR * 100)]}
                    min={-15}
                    max={15}
                    step={1}
                    onValueChange={handleEurBufferChange}
                    className="flex-1"
                  />
                  <span className="text-muted-foreground w-12 text-right font-mono font-medium">
                    {Math.round(config.fxPessimisticBufferPct.EUR * 100)}%
                  </span>
                </div>
                <span className="text-muted-foreground text-[10px]">
                  Applied to EUR-denominated contracts and equity.
                </span>
              </div>

              {/* Calendar & Hours Config */}
              <div className="flex flex-col justify-between gap-1 sm:col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-medium">Working Calendar Norms:</span>
                  <span className="text-muted-foreground font-mono text-[11px]">
                    {config.defaultWorkingDaysPerYear} days • {config.defaultStateHolidaysCount} holidays
                  </span>
                </div>
                <span className="text-muted-foreground text-[10px]">
                  Standard Polish working year has 252 weekdays and 13 weekday public holidays (2,016 billable hours).
                </span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
