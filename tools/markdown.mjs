/** The little Markdown our supplement uses, as Foundry journal HTML. Not a general converter. */
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));

export function toHtml(md) {
  const out = [];
  const list = (block, tag, mark) => `<${tag}>${block.map((l) => `<li>${inline(l.replace(mark, ""))}</li>`).join("")}</${tag}>`;
  for (const chunk of md.trim().split(/\n{2,}/)) {
    let lines = chunk.split("\n");
    const heading = lines[0].match(/^(#{3,4}) (.+)/);
    if (heading) {
      out.push(`<h${heading[1].length - 1}>${inline(heading[2])}</h${heading[1].length - 1}>`);
      lines = lines.slice(1);
      if (!lines.length) continue;
    }
    const block = lines.filter((l) => l !== "---");
    if (!block.length) continue;
    if (block[0].startsWith("|")) {
      const [head, , ...rows] = block;
      out.push(`<table><thead><tr>${cells(head).map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    } else if (block[0].startsWith("> ")) out.push(`<blockquote><p>${inline(block.map((l) => l.replace(/^> ?/, "")).join(" "))}</p></blockquote>`);
    else if (/^- /.test(block[0])) out.push(list(block, "ul", /^- /));
    else if (/^\d+\. /.test(block[0])) out.push(list(block, "ol", /^\d+\. /));
    else if (block[0].startsWith("// ")) out.push(`<p><em>${inline(block[0].slice(3))}</em></p>`);
    else if (block.length === 1 && /[A-Z]/.test(block[0]) && !/[a-z]/.test(block[0])) out.push(`<h3>${inline(block[0])}</h3>`); // a table's title
    else out.push(`<p>${inline(block.join(" "))}</p>`);
  }
  return out.join("");
}

/** The supplement as pages: one per second-level heading, with the opening lines folded into the first. */
export function toPages(md, { skip = [] } = {}) {
  const [front, ...parts] = md.split(/^## /m);
  const pages = parts.map((p) => {
    const [name, ...rest] = p.split("\n");
    return { name: name.trim(), html: toHtml(rest.join("\n")) };
  });
  pages[0].html = toHtml(front.replace(/^# .+\n/, "")) + pages[0].html;
  return pages.filter((p) => !skip.includes(p.name));
}
