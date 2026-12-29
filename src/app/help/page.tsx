import Link from "next/link";
import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "How scoring and routes work",
  description:
    "How Fjell Lift ranks practice areas from the wind forecast and plans ski ascent routes from terrain data.",
};

export default function HelpPage() {
  return (
    <div className="flex min-h-full flex-col bg-[var(--background)]">
      <header className="border-b border-teal-900/10 bg-white/90 px-4 py-3 backdrop-blur-sm">
        <Link
          href="/"
          className="text-sm font-medium text-teal-800 hover:text-teal-950 hover:underline"
        >
          ← Home
        </Link>
        <span className="mx-2 text-zinc-300">·</span>
        <Link
          href="/map"
          className="text-sm font-medium text-teal-800 hover:text-teal-950 hover:underline"
        >
          Map
        </Link>
      </header>

      <article className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 text-sm leading-relaxed text-zinc-800">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">How scoring works</h1>
        <p className="mt-2 text-xs text-zinc-500">
          Forecast ranking is a heuristic — not a safety guarantee. Always verify conditions on site.
        </p>

        <div className="mt-6 space-y-6">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">What the number means</h2>
            <p>
              Each ranked area gets a <strong>score from 0–100</strong> for the selected forecast hour. Higher
              is better. The list is sorted by that score. Scores combine wind speed fit, gustiness, how well
              direction matches the area, and (when you are signed in) a small boost from your past sessions
              at that spot.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">Wind speed</h2>
            <p>
              Speed is compared to <strong>bands</strong> for the active sport: minimum / maximum rideable
              wind, and an <strong>ideal</strong> band in the middle. Inside the ideal band the speed
              component is strongest; toward the edges of the allowed window it falls off. You can customize
              bands and how strongly speed matters in{" "}
              <Link href="/map" className="font-medium text-teal-800 underline hover:text-teal-950">
                Plan → Your forecast scoring
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">Gust penalty</h2>
            <p>
              Large <strong>gust factor</strong> (gust speed vs steady wind) reduces the score. The penalty
              scales with your <strong>gust penalty</strong> weight in scoring preferences.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">Direction</h2>
            <p>
              If the area has <strong>wind sectors</strong>, forecast direction must fall in a good sector;
              when you set an <strong>optimal</strong> wind direction, the score gets a bonus that fades as
              the forecast moves away from that bearing. The width of that match is controlled by{" "}
              <strong>± degrees around optimal</strong> (global and per-area). Your{" "}
              <strong>direction emphasis</strong> slider controls how much this multiplier moves the final
              score.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">Multi-point areas</h2>
            <p>
              For large polygons the app may sample several spots inside the area. How those samples are
              combined (e.g. representative vs conservative) affects the wind used for ranking; the in-app{" "}
              <strong>How ranking &amp; map work</strong> disclosure on the Plan tab has more detail on map
              symbols and forecast sources.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">What is not in the score</h2>
            <p>
              For example <strong>visibility</strong> may appear on labels for context but is{" "}
              <strong>not</strong> part of the numeric score. Terrain elevation affects which weather provider
              and elevation are used for the forecast, not a separate visibility term.
            </p>
          </section>
        </div>

        <h1
          id="routes"
          className="mt-12 scroll-mt-4 text-2xl font-semibold tracking-tight text-zinc-900"
        >
          How routes are planned
        </h1>
        <p className="mt-2 text-xs text-zinc-500">
          Every route is an unverified draft, not a safe route. A gentle line can still cross
          avalanche terrain. Check{" "}
          <a
            href="https://www.varsom.no/en/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Varsom
          </a>
          , maps and the terrain itself, and make your own decisions.
        </p>

        <div className="mt-6 space-y-6">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">What the planner does</h2>
            <p>
              The <strong>Route</strong> tab finds a gentle way up on skis between points on the map or
              along a GPX track. It loads elevations from Kartverket and the steepness and avalanche
              runout map from NVE, then searches for the line with the lowest cost inside your limits.
              It works in <strong>Norway only</strong>, and one plan can span at most 25 km. The search
              runs in your browser.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">Limits and preferences</h2>
            <p>
              <strong>Limits</strong> are never crossed: the corridor around your points, the steepest
              skin track, ground slope, kick-turn and drop, and any NVE zone set to{" "}
              <strong>Block</strong>. <strong>Preferences</strong> only make ground more expensive:
              losing height, gullies, bumpy ground, and zones set to <strong>Prefer around</strong>.
              These costs are planning weights, not an avalanche risk score.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">When no route is found</h2>
            <p>
              The planner never loosens a limit by itself. It names the point or the leg that is closed,
              what closes it, and which settings to try.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">Saved routes</h2>
            <p>
              When you are signed in, routes are saved in your account and show up on every device you
              sign in on. Only you can see them. When you are signed out, they stay in the browser and
              move to your account the next time you sign in there.
            </p>
            <p>
              To change a saved route, open it from the list, move its points or change its settings, and
              plan again. <strong>Save changes</strong> replaces the saved route, and{" "}
              <strong>Save as new</strong> keeps both. To rename it, change its name before saving.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">What routes leave out</h2>
            <p>
              Snow, weather, the avalanche forecast, cornices, ice, vegetation, streams, access rights
              and the way down. Ground without an NVE marking is not cleared as safe. The wind forecast
              for your areas does not affect the route either.
            </p>
          </section>
        </div>
      </article>

      <SiteFooter />
    </div>
  );
}
