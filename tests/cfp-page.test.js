import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(resolve(root, "index.html"), "utf8");

function loadPage() {
  const dom = new JSDOM(html, { url: "https://ignitetheholidays.com/" });
  return { document: dom.window.document };
}

describe("page structure", () => {
  const { document } = loadPage();

  it("every in-page nav link targets an element that exists", () => {
    for (const a of document.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute("href").slice(1);
      expect(document.getElementById(id), `missing anchor target #${id}`).toBeTruthy();
    }
  });

  it("links every page section from the nav", () => {
    const navTargets = [...document.querySelectorAll("nav.nav-links a")].map((a) =>
      a.getAttribute("href")
    );
    for (const section of document.querySelectorAll("main section[id]")) {
      if (section.id === "cfp") continue; // reached via the Submit button instead
      expect(navTargets, `nav is missing #${section.id}`).toContain(`#${section.id}`);
    }
  });

  it("only references allowed external hosts", () => {
    const allowed = [
      "fonts.googleapis.com",
      "fonts.gstatic.com",
      "orlandodevs.com",
      "www.orlandodevs.com",
      "forms.gle",
      "discord.gg",
      "www.google.com", // Google Maps link to the venue
      "www.linkedin.com", // organizer profile
      "calendar.google.com", // "Add to Google Calendar" link
      "www.meetup.com", // free RSVP for attendees
      "emdesigns.ai", // speaker links from their submissions
      "www.youtube.com",
      "qr-layers.vercel.app",
      "sessionize.com",
      "ignitetheholidays.com", // canonical / og:url
      "schema.org", // JSON-LD vocabulary, not a fetched resource
    ];
    for (const [, host] of html.matchAll(/https:\/\/([a-z0-9.-]+)/gi)) {
      expect(allowed, `unexpected external host ${host}`).toContain(host.toLowerCase());
    }
  });
});

describe("Call for Proposals — Google Form", () => {
  const { document } = loadPage();
  const FORM_URL = "https://forms.gle/wcGC6ooTzoR2qAAP6";

  it("links out to the Google Form rather than embedding a form", () => {
    expect(document.getElementById("cfpForm")).toBeNull();
    expect(document.querySelector('button[type="submit"]')).toBeNull();
    const cta = document.getElementById("cfpCta");
    expect(cta).toBeTruthy();
    const submit = [...cta.querySelectorAll("a")].find(
      (a) => a.getAttribute("href") === FORM_URL
    );
    expect(submit, "CFP section should link to the Google Form").toBeTruthy();
  });

  it("opens every form link in a new tab safely", () => {
    const formLinks = [...document.querySelectorAll(`a[href="${FORM_URL}"]`)];
    expect(formLinks.length).toBeGreaterThanOrEqual(1);
    for (const a of formLinks) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toMatch(/noopener/);
    }
  });

  it("the hero and nav Submit buttons point at the form", () => {
    const labels = [...document.querySelectorAll(`a[href="${FORM_URL}"]`)].map((a) =>
      a.textContent.toLowerCase()
    );
    expect(labels.some((l) => l.includes("submit"))).toBe(true);
  });
});

describe("accessibility", () => {
  const { document } = loadPage();

  it("declares the document language", () => {
    expect(document.documentElement.getAttribute("lang")).toBe("en");
  });

  it("has a skip link that targets the main landmark", () => {
    const skip = document.querySelector(".skip-link");
    expect(skip).toBeTruthy();
    const target = skip.getAttribute("href").slice(1);
    expect(document.getElementById(target)).toBeTruthy();
  });

  it("has exactly one h1", () => {
    expect(document.querySelectorAll("h1")).toHaveLength(1);
  });

  it("hides decorative emoji from assistive tech", () => {
    // every bare emoji should sit inside an aria-hidden container
    const emojiHosts = [...document.querySelectorAll('[aria-hidden="true"]')]
      .map((el) => el.textContent)
      .join("");
    for (const emoji of ["🔥", "🎤", "✨"]) {
      expect(emojiHosts, `${emoji} should be aria-hidden`).toContain(emoji);
    }
  });

  it("keeps gradient text visible in forced-colors (high contrast) mode", () => {
    expect(html).toMatch(/@media \(forced-colors: active\)/);
  });

  it("marks up the timeline as an ordered list with machine-readable dates", () => {
    const items = document.querySelectorAll("#dates ol.timeline > li");
    expect(items.length).toBeGreaterThanOrEqual(4);
    expect(document.querySelectorAll("#dates time[datetime]").length).toBeGreaterThanOrEqual(3);
  });

  it("puts each format number inside its card heading", () => {
    for (const num of document.querySelectorAll("#format .num")) {
      expect(num.closest("h3")).toBeTruthy();
    }
  });

  it("labels every new-tab link so screen reader users are warned", () => {
    for (const a of document.querySelectorAll('a[target="_blank"]')) {
      expect(a.getAttribute("rel")).toMatch(/noopener/);
      expect(a.getAttribute("aria-label") ?? "").toMatch(/new tab/i);
    }
  });
});

describe("event details and privacy", () => {
  const { document } = loadPage();

  it("does not expose a personal email address", () => {
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(html).not.toMatch(/@gmail\.com/i);
  });

  it("names the venue and address", () => {
    const details = document.getElementById("details").textContent;
    expect(details).toContain("Zymarium Meadery");
    expect(details).toContain("1121 N Mills Ave");
  });

  it("links the code of conduct from the details, CFP and footer", () => {
    const coc = 'a[href="https://www.orlandodevs.com/code-of-conduct"]';
    for (const where of ["#details", "#cfp", "footer"]) {
      expect(document.querySelector(`${where} ${coc}`), `CoC link missing in ${where}`).toBeTruthy();
    }
  });

  it("states the age policy", () => {
    expect(document.getElementById("details").textContent).toMatch(/all ages/i);
  });

  it("has speakers, attend, sponsors and FAQ sections", () => {
    for (const id of ["speakers", "attend", "sponsors", "faq"]) {
      expect(document.getElementById(id), `missing #${id}`).toBeTruthy();
    }
    expect(document.querySelectorAll("#faq details > summary").length).toBeGreaterThanOrEqual(8);
  });

  it("links to the free Meetup RSVP", () => {
    const link = document.querySelector('#attend a[href="https://www.meetup.com/orlandodevs/events/317619981/"]');
    expect(link).toBeTruthy();
    expect(document.getElementById("attend").textContent).toMatch(/free/i);
    expect(html).not.toMatch(/eventbrite/i);
  });

  it("offers a valid calendar invite for the event", () => {
    const link = document.querySelector('#attend a[href$=".ics"]');
    expect(link).toBeTruthy();
    const ics = readFileSync(resolve(root, link.getAttribute("href")), "utf8");
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics).toMatch(/\r\nEND:VCALENDAR\r\n$/);
    // 7pm Eastern (EST, UTC-5) on Dec 10 is 00:00 UTC on Dec 11
    expect(ics).toContain("DTSTART:20261211T000000Z");
    expect(ics).toContain("DTEND:20261211T020000Z");
    expect(ics).toContain("Zymarium Meadery");
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
  });

  it("ships valid schema.org Event data", () => {
    const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
    expect(ld["@type"]).toBe("Event");
    expect(ld.location.name).toBe("Zymarium Meadery");
    expect(ld.startDate).toMatch(/^2026-12-10T19:00/);
  });
});

describe("branding", () => {
  const { document } = loadPage();

  it("uses the Ignite the Holidays name, not Summer", () => {
    expect(html).not.toMatch(/Ignite the Summer/i);
    expect(document.title).toMatch(/Ignite the Holidays/i);
  });
});

describe("Speakers — lineup", () => {
  const { document } = loadPage();
  const talks = [...document.querySelectorAll("#speakers .lineup .talk")];

  it("lists all ten talks with a title and speaker, Will Gorman first", () => {
    expect(talks).toHaveLength(10);
    for (const talk of talks) {
      expect(talk.querySelector(".talk-title").textContent.trim()).not.toBe("");
      expect(talk.querySelector(".talk-speaker").textContent.trim()).not.toBe("");
    }
    expect(talks[0].querySelector(".talk-speaker").textContent).toMatch(/^Will Gorman/);
  });

  it("numbers the talks 01 to 10 across both parts", () => {
    expect(talks.map((t) => t.querySelector(".slot").textContent)).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i + 1).padStart(2, "0"))
    );
    const second = document.querySelectorAll("#speakers .lineup")[1];
    expect(second.getAttribute("start")).toBe("7");
  });

  it("describes every talk", () => {
    for (const talk of talks) {
      expect(talk.querySelector(".talk-desc").textContent.trim().length).toBeGreaterThan(30);
    }
  });

  it("opens speaker links in a new tab safely", () => {
    const links = document.querySelectorAll("#speakers .talk-speaker a");
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toMatch(/noopener/);
    }
  });

  it("lists each speaker once", () => {
    const names = talks.map((t) => t.querySelector(".talk-speaker").firstChild.textContent.trim());
    expect(new Set(names).size).toBe(names.length);
  });

  it("no longer says the lineup is coming soon", () => {
    expect(document.getElementById("speakers").textContent).not.toMatch(/still reading pitches/i);
  });
});
