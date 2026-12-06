import type { Metadata } from "next";

export const metadata: Metadata = {
  description:
    "RAG pipelines, agentic workflows, evaluation, and MLOps, built and handed over by an engineer who knows on-call.",
};

export default function ServicesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}