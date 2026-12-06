import type { Metadata } from "next";
import { Atom, ShieldCheck, Workflow } from "lucide-react";

import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { BentoCard } from "@/components/ui/bento-card";
import { ProfileCard } from "@/components/ui/profile-card";
import { ProcessSteps, type Step } from "@/components/ui/process-steps";
import { CTASection } from "@/components/sections/cta-section";
import {
  SlideUp,
  FadeIn,
  StaggerContainer,
  StaggerItem,
  TiltCard,
  CountUp,
} from "@/components/motion";
import { team } from "@/content/team";
import { siteConfig } from "@/lib/constants";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "About",
  description: `${siteConfig.founderName} builds evidence-gated RAG systems, agent authority models, and evaluation harnesses for regulated work.`,
  path: "/about",
  image: {
    url: "/founder.jpg",
    width: 1024,
    height: 1024,
    alt: siteConfig.founderName,
  },
});

/** Proof metrics — mirror the homepage statbar values for consistency. */
const PROOF_STATS = [
  {
    label: "p95 Retrieval Latency",
    value: <CountUp value={0.9} decimals={1} suffix="s" />,
  },
  {
    label: "Sources Cited per Answer",
    value: <CountUp value={4} />,
  },
  {
    label: "Citation granularity",
    value: "Line-level",
  },
  {
    label: "Uptime Guarantee",
    value: <CountUp value={99.9} decimals={1} suffix="%" />,
  },
];

/** Tenet tiles — claims extracted verbatim from the mission paragraph. */
const TENETS = [
  {
    icon: ShieldCheck,
    title: "Verifiable",
    body: "Every system I ship is measured against RAGAS telemetry. A prosecutor node sends the draft back until faithfulness clears 90%.",
  },
  {
    icon: Atom,
    title: "Physics-Informed",
    body: "Drift thresholds come from each feature's own variance, not a global cutoff.",
  },
  {
    icon: Workflow,
    title: "Self-Correcting",
    body: "Deterministic LangGraph systems with adversarial verification. A failed check triggers a retry, not a confident guess.",
  },
];

/** The evolution journey — same phases, rendered as the ProcessSteps zigzag. */
const evolutionPhases: Step[] = [
  {
    title: "2018 · The Foundation",
    description:
      "Launched Lexpertz Technologies, doing SEO, digital marketing, and web architecture. That was the first business, and the first lesson in shipping for clients.",
    theme: "cyan",
  },
  {
    title: "2023 · The Catalyst: 2 Weeks to 3 Days",
    description:
      "A physics topic that usually took two weeks to learn took three days with a generative model. I have been building with the same force multiplier since.",
    theme: "blue",
  },
  {
    title: "2024 · The Strategic Pivot",
    description:
      "Moved from general web work into AI engineering: RAG pipelines, LangGraph agents, and systems that make decisions. The shift was from using tools to building them.",
    theme: "indigo",
  },
  {
    title: "2025-2026 · Lexpertz AI: The Visionary Phase",
    description:
      "Now building agentic workflows with adversarial verification, drift monitoring tuned to each feature's variance, and RAG pipelines that cite their sources. The open-source work is the proof.",
    theme: "cyan",
  },
];

export default function AboutPage() {
  const founder = team[0];
  if (!founder) return null;

  return (
    <>
      <Container className="py-16 md:py-24">
        <SlideUp className="mx-auto max-w-3xl">
          <Badge variant="outline" className="mb-4 w-fit">
            Founder & Lead AI Engineer
          </Badge>
          <h1 className="heading-page">
            Built by a physicist who ships AI systems that can prove what they
            did.
          </h1>
        </SlideUp>

        <div className="mt-12">
          <ProfileCard
            name={founder.name}
            title={founder.role}
            description={founder.bio}
            imageUrl={founder.avatar}
            githubUrl={founder.socials?.github}
            twitterUrl={founder.socials?.x}
            linkedinUrl={founder.socials?.linkedin}
          />
        </div>

        <FadeIn className="mt-14">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {PROOF_STATS.map((stat) => (
              <StatCard key={stat.label} label={stat.label} value={stat.value} />
            ))}
          </div>
        </FadeIn>

        <Section id="mission" className="mx-auto max-w-3xl">
          <h2 className="heading-section">Physics-Informed Intelligence</h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Lexpertz exists because language models still invent facts, drift
            after a data change, and fail without telling anyone. I build
            systems that check their own output: deterministic LangGraph
            agents, drift detection tuned to each feature, and retrieval that
            cites the sentence it used.
          </p>

          <StaggerContainer className="mt-8 grid gap-4 md:grid-cols-3">
            {TENETS.map((tenet) => {
              const Icon = tenet.icon;
              return (
                <StaggerItem key={tenet.title}>
                  <TiltCard className="h-full">
                    <BentoCard className="h-full">
                      <div className="flex h-full flex-col gap-3">
                        <Icon
                          aria-hidden="true"
                          className="h-6 w-6 text-brand-cyan"
                        />
                        <h3 className="heading-card">{tenet.title}</h3>
                        <p className="text-sm text-muted-foreground">
                          {tenet.body}
                        </p>
                      </div>
                    </BentoCard>
                  </TiltCard>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </Section>

        <Section
          id="evolution"
          className="mx-auto w-full max-w-[1000px]"
        >
          <Badge variant="outline" className="mb-6 w-fit">
            The Evolution Journey
          </Badge>
          <h2 className="heading-section">
            From digital marketing to Physics-informed AI architecture.
          </h2>
          <ProcessSteps steps={evolutionPhases} className="mt-8" />
        </Section>
      </Container>

      <CTASection />
    </>
  );
}
