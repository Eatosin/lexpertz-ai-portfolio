import type { TeamMemberSurface } from "./types";

export const team: TeamMemberSurface[] = [
  {
    slug: "owadokun-tosin-tobi",
    name: "Owadokun Tosin Tobi",
    role: "Founder & Lead AI Engineer",
    bio: "I'm an open-source contributor and the maintainer of dshify, a published CLI and its DSH plugin for agent-harness migration. My Gemini 2.0 thinking patch was merged into Google's LangExtract through PR #553, with co-author credit. I do rigorous AI engineering at the harness layer: MCP servers and tool surfaces, agent architecture, filesystem and folder semantics, and the evaluation harnesses that make a base model perform at its best.",
    avatar: "/founder.jpg",
    socials: {
      github: "https://github.com/Eatosin",
      linkedin: "https://www.linkedin.com/in/owadokun-tosin-tobi-6159091a3",
      x: "https://x.com/TosinOwadokun",
      email: "brief@mail.lexpertzai.cc",
    },
  },
];

export const getTeamMemberBySlug = (slug: string) =>
  team.find((m) => m.slug === slug);
