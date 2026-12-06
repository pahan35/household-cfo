import type { Metadata } from "next";

import type { TravelConfig } from "@/lib/schemas/travel-config";
import { resolveActionAuth } from "@/server/actions/action-client";
import { getTravelConfig } from "@/server/services/travel-config-service";

import { TripsConcertsDashboard } from "./trips-concerts-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trips & Concerts | Family Budget",
  description:
    "Episode-based travel detection, pre-booking attribution, untagged date-window candidate discovery, and concert costing.",
};

export default async function TripsConcertsPage() {
  let initialTravelConfig: TravelConfig | undefined;
  try {
    const auth = await resolveActionAuth();
    if (auth) {
      initialTravelConfig = await getTravelConfig(auth);
    }
  } catch {
    // Graceful fallback: client SWR hook will fetch travel configuration when session/API becomes ready
  }

  return <TripsConcertsDashboard initialTravelConfig={initialTravelConfig} />;
}
