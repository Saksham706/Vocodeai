import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE_URL = "https://vocodeai.com";
const DEFAULT_ROBOTS =
  "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
const NOINDEX_ROBOTS = "noindex, nofollow";

const ROUTE_META = {
  "/": {
    title: "Vocodeai — AI Cloud IDE, Voice Coding & Docker Sandboxes",
    description:
      "Vocodeai is an AI-native cloud IDE with instant Docker sandboxes, real-time team collaboration, voice coding via Voca AI, Monaco Editor, and multi-tab terminals.",
    canonical: `${SITE_URL}/`,
    robots: DEFAULT_ROBOTS,
  },
  "/docs": {
    title: "Vocodeai Documentation — Architecture, Collaboration & Voice AI",
    description:
      "Official Vocodeai developer documentation: cloud IDE architecture, real-time team collaboration, Docker sandboxes, Voca AI voice commands, REST API, and hotkeys.",
    canonical: `${SITE_URL}/docs`,
    robots: DEFAULT_ROBOTS,
  },
  "/dashboard": {
    title: "Workspaces Dashboard — Vocodeai",
    description: "Manage, create, and launch your cloud container workspaces on Vocodeai.",
    canonical: `${SITE_URL}/dashboard`,
    robots: NOINDEX_ROBOTS,
  },
  "/login": {
    title: "Sign In — Vocodeai",
    description: "Log in to your Vocodeai account and access your cloud coding workspaces.",
    canonical: `${SITE_URL}/`,
    robots: NOINDEX_ROBOTS,
  },
  "/signup": {
    title: "Get Started Free — Vocodeai",
    description: "Create your Vocodeai account and start building with AI in isolated cloud environments.",
    canonical: `${SITE_URL}/`,
    robots: NOINDEX_ROBOTS,
  },
  "/forgot": {
    title: "Reset Password — Vocodeai",
    description: "Recover access to your Vocodeai account securely.",
    canonical: `${SITE_URL}/`,
    robots: NOINDEX_ROBOTS,
  },
  "/reset": {
    title: "Set New Password — Vocodeai",
    description: "Complete your Vocodeai password reset.",
    canonical: `${SITE_URL}/reset`,
    robots: NOINDEX_ROBOTS,
  },
  "/oauth-success": {
    title: "Completing Sign In — Vocodeai",
    description: "Completing OAuth authentication for Vocodeai.",
    canonical: `${SITE_URL}/oauth-success`,
    robots: NOINDEX_ROBOTS,
  },
};

function upsertMetaTag(selector, attrName, attrValue, content) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLinkTag(rel, href) {
  let el = document.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function upsertRouteJsonLd(path) {
  const scriptId = "vocodeai-route-jsonld";
  const existing = document.getElementById(scriptId);

  if (path !== "/docs") {
    if (existing) existing.remove();
    return;
  }

  const docsSchema = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "Vocodeai Documentation & Developer Guide",
    description:
      "Official Vocodeai documentation covering cloud IDE architecture, Docker container sandboxes, Voca AI voice coding, REST API, and keyboard shortcuts.",
    url: `${SITE_URL}/docs`,
    mainEntityOfPage: `${SITE_URL}/docs`,
    author: {
      "@type": "Organization",
      name: "Vocodeai",
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      name: "Vocodeai",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/icon.png`,
      },
    },
  };

  let script = existing;
  if (!script) {
    script = document.createElement("script");
    script.id = scriptId;
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(docsSchema);
}

export default function PageMeta() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    let meta = ROUTE_META[path];

    if (!meta && (path === "/workspace" || path.startsWith("/workspace/"))) {
      meta = {
        title: "Workspace — Vocodeai Cloud IDE",
        description: "Editing, compiling, and running code in a secure Vocodeai container sandbox.",
        canonical: `${SITE_URL}/workspace`,
        robots: NOINDEX_ROBOTS,
      };
    } else if (!meta && path.startsWith("/admin")) {
      meta = {
        title: "Admin Console — Vocodeai",
        description: "Vocodeai administration console.",
        canonical: `${SITE_URL}/admin`,
        robots: NOINDEX_ROBOTS,
      };
    } else if (!meta) {
      meta = {
        title: "Page Not Found — Vocodeai",
        description: "The requested page could not be found on Vocodeai.",
        canonical: `${SITE_URL}${path}`,
        robots: NOINDEX_ROBOTS,
      };
    }

    document.title = meta.title;
    upsertMetaTag('meta[name="description"]', "name", "description", meta.description);
    upsertMetaTag('meta[name="robots"]', "name", "robots", meta.robots);
    upsertLinkTag("canonical", meta.canonical);

    upsertMetaTag('meta[property="og:title"]', "property", "og:title", meta.title);
    upsertMetaTag('meta[property="og:description"]', "property", "og:description", meta.description);
    upsertMetaTag('meta[property="og:url"]', "property", "og:url", meta.canonical);

    upsertMetaTag('meta[name="twitter:title"]', "name", "twitter:title", meta.title);
    upsertMetaTag('meta[name="twitter:description"]', "name", "twitter:description", meta.description);
    upsertMetaTag('meta[name="twitter:url"]', "name", "twitter:url", meta.canonical);

    upsertRouteJsonLd(path);
  }, [location.pathname]);

  return null;
}
