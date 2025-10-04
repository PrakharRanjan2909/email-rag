// Sanitize utility
import sanitizeHtml from "sanitize-html";

export function sanitizeEmailHtml(html) {
  return sanitizeHtml(html || "", {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      "img",
      "table",
      "thead",
      "tbody",
      "tr",
      "td",
      "th",
    ]),
    allowedAttributes: {
      a: ["href", "name", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      "*": ["style", "class"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    // Block remote image loading by stripping src; you can add a click-to-load flow later
    transformTags: {
      img: () => ({ tagName: "img", attribs: { src: "" } }),
    },
    disallowedTagsMode: "discard",
  });
}

export function snippetFromText(text) {
  const t = (text || "").replace(/\s+/g, " ").trim();
  return t.slice(0, 200);
}
