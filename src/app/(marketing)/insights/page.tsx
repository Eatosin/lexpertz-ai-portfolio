import { Container } from "@/components/ui/container";
import { Badge } from "@/components/ui/badge";
import { BlogPostCard } from "@/components/ui/blog-post-card";
import { InlineCapture } from "@/components/blog";
import { SlideUp, StaggerContainer, StaggerItem } from "@/components/motion";
import { getPublishedInsights } from "@/content/insights";
import { buildMetadata } from "@/lib/seo";
import type { Metadata } from "next";

export const metadata: Metadata = buildMetadata({
  title: "Insights",
  description:
    "Technical notes on RAG, evals, and agents, written after we ship them.",
  path: "/insights",
});

export default async function InsightsPage() {
  const insights = await getPublishedInsights();
  return (
    <Container className="py-16 md:py-24">
      <SlideUp className="mb-10 border-b border-border pb-8">
        <Badge variant="outline" className="mb-4 w-fit">Field notes</Badge>
        <h1 className="heading-page">
          Engineering notes from production ML.
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
          Notes from building retrievers, agents, and eval harnesses for
          clients, including the parts that failed.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
          <span>{String(insights.length).padStart(2, "0")} dispatches</span>
          <span aria-hidden="true">·</span>
          <span>Newest first</span>
        </div>
      </SlideUp>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {insights.map((insight, i) => (
          <StaggerItem key={insight.slug} className="h-full">
            <BlogPostCard
              variant="media"
              category={insight.category}
              publishedAt={insight.publishedAt}
              title={insight.title}
              summary={insight.summary}
              imageUrl={insight.coverImage}
              href={`/insights/${insight.slug}`}
              readingTimeMinutes={insight.readingTimeMinutes}
              index={String(i + 1).padStart(2, "0")}
              className="h-full"
            />
          </StaggerItem>
        ))}
      </StaggerContainer>

      {/* The list is the proof; the kit is the next step. Readers who reach the
          bottom of the index are the ones most likely to run a test on their
          own system, so the ask sits after the value rather than above it. */}
      <InlineCapture variant="rag" />
    </Container>
  );
}
