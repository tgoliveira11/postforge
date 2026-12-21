"use client";

import { useState, useEffect } from "react";

const example =
  "## One idea a week\n\nThe trick is to start **small**.\n\n- Write down a question\n- Test the answer\n- Share what you learned\n\n> The next edition starts here.";

export function Workshop({ delay = 100 }: { delay?: number }) {
  const [value, setValue] = useState(example);
  const [html, setHtml] = useState("");
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { renderMarkdownToHtml } = await import("@/modules/markdown/markdown-renderer");
        const template = document.createElement("template");
        template.innerHTML = await renderMarkdownToHtml(value);
        // The inert template prevents network requests before removing user-supplied destinations.
        template.content.querySelectorAll("img").forEach((img) => img.replaceWith(img.alt));
        template.content.querySelectorAll("a").forEach((a) => a.removeAttribute("href"));
        if (active) setHtml(template.innerHTML);
      } catch {
        if (active) setHtml("<p>Preview unavailable. Try editing again.</p>");
      }
    }, delay);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [value, delay]);
  return (
    <section id="editor" className="wrap block-section">
      <span className="kicker">02 / Live editor</span>
      <h2>Try the editor.</h2>
      <p>Edit the Markdown to see a live preview. Your draft stays in this tab.</p>
      <div className="bench">
        <div>
          <div className="preview-title">
            <label htmlFor="draft">Markdown</label>
            <button type="button" onClick={() => setValue(example)}>
              Reset ↺
            </button>
          </div>
          <textarea
            maxLength={5000}
            id="draft"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <div>
          <div className="preview-title">
            Preview{" "}
            <span>
              {
                value
                  .trim()
                  .split(/\s+/)
                  .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
              }{" "}
              words
            </span>
          </div>
          <div className="proof" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </section>
  );
}
