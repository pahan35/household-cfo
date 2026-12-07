"use client";

import Link from "next/link";

import { CheckCircle2, ExternalLink, GraduationCap, HeartPulse, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

import type { ComputedTimeValueSummary, TimeValueMotivatorConfig } from "./time-value-types";

interface LearningRelaxRoiCardProps {
  config: TimeValueMotivatorConfig;
  computed: ComputedTimeValueSummary;
  onChange: (updated: TimeValueMotivatorConfig) => void;
}

export function LearningRelaxRoiCard({ config, computed, onChange }: LearningRelaxRoiCardProps) {
  const learningRoi = computed.learningRoi;
  const totalRelaxHours = computed.household.totalWeeklyRelaxHours;
  const totalLearningHours = computed.household.totalWeeklyLearningHours;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 1. Learning Subscription ROI & Career Lift */}
      <Card className="border-border/60 flex flex-col justify-between shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GraduationCap className="size-5 text-blue-500" />
              <div>
                <CardTitle className="text-base font-semibold">Learning Subscription ROI &amp; Skill Growth</CardTitle>
                <CardDescription className="text-xs">
                  Connected to ExternalProvider Learning expenses (#platform, #course, #tutor, #books).
                </CardDescription>
              </div>
            </div>

            <Link
              href="/dashboard/family-budget/lifestyle/learning"
              className="text-primary flex items-center gap-1 text-xs font-medium hover:underline"
            >
              <span>Learning Dashboard</span>
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="border-border/50 bg-background/50 rounded-md border p-2.5">
              <span className="text-muted-foreground block text-[11px]">Monthly Learning Spend:</span>
              <span className="text-foreground text-sm font-semibold">
                ~{learningRoi.monthlyExternalProviderLearningSpendPln.toLocaleString()} PLN / mo
              </span>
            </div>

            <div className="border-border/50 bg-background/50 rounded-md border p-2.5">
              <span className="text-muted-foreground block text-[11px]">Active Study Time:</span>
              <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                {totalLearningHours} hrs / week
              </span>
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground font-medium">Effective Active Cost per Study Hour:</span>
              <span className="text-foreground font-bold">
                {learningRoi.activeCostPerStudyHourPln > 0
                  ? `${learningRoi.activeCostPerStudyHourPln} PLN / hr`
                  : "0 PLN (Self-study / Free resources)"}
              </span>
            </div>
            <p className="text-muted-foreground text-[11px] leading-relaxed">
              Every hour of reclaimed drift invested in studying amortizes recurring platform subscriptions into
              high-yield career assets.
            </p>
          </div>

          <div className="border-border/40 space-y-2 border-t pt-1">
            <div className="flex justify-between text-xs">
              <Label className="text-muted-foreground text-xs">
                Projected Career Rate Compounding (+{config.learningProjectedRateGrowthPct}%):
              </Label>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                +{learningRoi.projectedCareerRateLiftPln} PLN / hr lift
              </span>
            </div>
            <Slider
              value={[config.learningProjectedRateGrowthPct]}
              min={1}
              max={20}
              step={1}
              onValueChange={([val]) =>
                onChange({
                  ...config,
                  learningProjectedRateGrowthPct: val,
                })
              }
            />
            <div className="text-muted-foreground flex justify-between text-[10px]">
              <span>+1% (Conservative)</span>
              <span>+20% (Senior / Staff Upskill)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Proper Restorative Relax & Wellness Balance */}
      <Card className="border-border/60 flex flex-col justify-between shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartPulse className="size-5 text-emerald-500" />
              <div>
                <CardTitle className="text-base font-semibold">Restorative Relax &amp; Wellness Balance</CardTitle>
                <CardDescription className="text-xs">
                  Swapping low-quality doom scrolling for intentional offline recovery &amp; couple wellness.
                </CardDescription>
              </div>
            </div>

            <Link
              href="/dashboard/family-budget/lifestyle/health-sport"
              className="text-primary flex items-center gap-1 text-xs font-medium hover:underline"
            >
              <span>Health &amp; Sport</span>
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <Sparkles className="size-4" />
                Household Restorative Time
              </span>
              <Badge className="border-emerald-500/30 bg-emerald-500/15 text-xs text-emerald-600 dark:text-emerald-400">
                {totalRelaxHours} hrs / week
              </Badge>
            </div>
            <p className="text-muted-foreground text-[11px] leading-relaxed">
              Intentional offline recharge (Pilates, massage, reading, long walks, quality couple time) prevents burnout
              and guarantees that side hustles do not erode mental and physical health.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="border-border/50 bg-background/50 space-y-1 rounded-md border p-2.5">
              <span className="text-muted-foreground block text-[11px]">Me (Intentional Relax):</span>
              <span className="text-foreground font-semibold">
                {config.me.reallocation.properRelaxHours} hrs / week
              </span>
            </div>
            <div className="border-border/50 bg-background/50 space-y-1 rounded-md border p-2.5">
              <span className="text-muted-foreground block text-[11px]">Wife (Intentional Relax):</span>
              <span className="text-foreground font-semibold">
                {config.wife.reallocation.properRelaxHours} hrs / week
              </span>
            </div>
          </div>

          <div className="border-border/50 bg-muted/20 flex items-center justify-between rounded-md border p-3 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-500" />
              <span className="text-foreground font-medium">Zero-Guilt Rest Protected</span>
            </div>
            <span className="text-muted-foreground text-[11px]">
              {computed.household.totalWeeklyJoyHours}h joyful screen time + {totalRelaxHours}h proper wellness
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
