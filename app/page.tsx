import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HeroSketches } from "@/components/landing/HeroSketches";
import { LandingMotion } from "@/components/landing/LandingMotion";
import { WorkspacePreview } from "@/components/landing/WorkspacePreview";
import "./landing.css";

export const metadata: Metadata = {
  title: "EK Planner | Floor Plans & 3D Home Design",
  description:
    "Draw floor plans to scale, furnish rooms, and walk through your home in 3D. Design in your browser without an account.",
};

const navigation = [
  { label: "Sample project", href: "#sample" },
  { label: "Planning tools", href: "#tools" },
  { label: "Questions", href: "#questions" },
];

const tools = [
  {
    label: "Floor plans",
    icon: "interior.svg",
    title: "Draw to scale",
    description:
      "Set exact wall lengths, place doors and windows, and see how much room you really have.",
  },
  {
    label: "House & site",
    icon: "exterior.svg",
    title: "Design beyond the walls",
    description:
      "Add another storey, fit a roof, or lay out a garden, terrace and fence on the same plan.",
  },
  {
    label: "Walkthrough",
    icon: "visualization.svg",
    title: "Walk it at eye level",
    description:
      "Step inside your layout in 3D, climb the stairs, and use Sun Study to see where the shadows fall.",
  },
];

const questions = [
  {
    question: "Do I need an account to draw?",
    answer:
      "No. You can open the editor, draw a plan and explore it in 3D as a guest.",
  },
  {
    question: "Can I switch between 2D and 3D?",
    answer:
      "Yes. The editor opens in 3D. Switch to 2D to work on your floor plan and back to 3D to see the same project.",
  },
  {
    question: "Can I plan a garden or a second storey?",
    answer:
      "Yes. Draw rooms on multiple floors and plan outdoor spaces such as gardens, terraces, and fences in the same project.",
  },
];

function EditorLink({ small = false }: { small?: boolean }) {
  return (
    <Link
      href="/editor"
      prefetch={false}
      className={`landing-action${small ? " landing-action-small" : ""}`}
    >
      {small ? "Open editor" : "Start drawing"}{" "}

    </Link>
  );
}

function Navigation({ label }: { label: string }) {
  return (
    <nav className="landing-nav" aria-label={label}>
      {navigation.map((item) => (
        <a key={item.href} href={item.href}>
          {item.label}
        </a>
      ))}
    </nav>
  );
}

export default function HomePage() {
  return (
    <LandingMotion>
      <a href="#main" className="landing-skip">
        Skip to content
      </a>
      <header className="landing-header">
        <div className="landing-shell landing-header-inner">
          <Link href="/" className="landing-brand" aria-label="EK Planner home">
            <Image
              src="/brand/ek-planner-logo.png"
              alt=""
              width={100}
              height={100}
            />
          </Link>
          <Navigation label="Main navigation" />
          <EditorLink small />
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <section className="landing-drafting" aria-labelledby="landing-title">
          <HeroSketches />
          <div className="landing-shell landing-hero">
            <WorkspacePreview />
            <div data-landing-motion-intro className="landing-hero-copy">
              <h1
                id="landing-title"
                className="landing-title uppercase font-serif"
              >
                A home starts
                <br />
                with a{" "}
                <span className="landing-line-word">
                  line
                  <svg
                    className="landing-line-mark"
                    viewBox="0 0 220 42"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path
                      data-landing-line-stroke
                      pathLength="1"
                      d="M3 35C27 19 58 8 70 11S53 27 64 29C75 32 97 14 107 19S105 34 119 34C132 35 146 22 157 22S171 27 186 20 203 11 217 7"
                    />
                  </svg>
                </span>
                .
              </h1>
              <p className="landing-summary">
                Draw a room to scale, plan the garden, then walk through the
                whole house in 3D.
              </p>
              <div className="landing-actions">
                <EditorLink />
                <a href="#sample" className="landing-action landing-secondary">
                  See the sample
                </a>
              </div>
            </div>
          </div>
        </section>

        <div className="landing-tool-strip">
          <ul className="landing-shell" aria-label="Available tools">
            {[
              "Walls & openings",
              "Furniture & finishes",
              "Stairs & roofs",
              "Gardens & terraces",
              "3D walkthrough",
              "Sun Study",
            ].map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </ul>
        </div>

        <section
          id="tools"
          className="landing-shell landing-tools"
          aria-labelledby="tools-title"
        >
          <div className="landing-section-head">
            <p className="landing-kicker">The drawing tools</p>
            <h2 id="tools-title">One plan, from footprint to furniture.</h2>
          </div>
          <div className="landing-tool-grid" data-landing-reveal>
            {tools.map((tool) => (
              <article className="landing-tool" key={tool.label}>
                <div className="landing-tool-top">
                  <span className="landing-label">{tool.label}</span>
                  <Image
                    src={`/landing/${tool.icon}`}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                  />
                </div>
                <h3>{tool.title}</h3>
                <p>{tool.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="questions" className="landing-faq">
          <div className="landing-shell landing-faq-inner">
            <div className="landing-section-head">
              <p className="landing-kicker">Before you draw</p>
              <h2>Good to know.</h2>
            </div>
            <div className="landing-answers" data-landing-reveal>
              {questions.map(({ question, answer }) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-end">
          <div className="landing-shell landing-end-inner">
            <h2>Start with one room.</h2>
            <EditorLink />
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-shell landing-footer-inner">
          <Link href="/" className="landing-brand">
            EK Planner
          </Link>
          <Navigation label="Footer navigation" />
        </div>
      </footer>
    </LandingMotion>
  );
}
