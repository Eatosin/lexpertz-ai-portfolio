import type { TeamMemberSurface } from "./types";

export const team: TeamMemberSurface[] = [
  {
    slug: "owadokun-tosin-tobi",
    name: "Owadokun Tosin Tobi",
    role: "Founder & Lead AI Engineer",
    bio: "I studied physics and now build production AI systems. Most of my work is making model output checkable: deterministic LangGraph agents, drift detection tuned to each feature, and retrieval pipelines that cite their sources. Open-source projects include NewsAgent Pro, Spectre, PolyMind, and Sentinel. I write the system, then hand over the tests that keep it honest.",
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
