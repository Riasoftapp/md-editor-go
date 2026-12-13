import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({
  gfm: true,
  breaks: true,
});

export function renderMarkdown(container, markdownText) {
  try {
    const rawHtml = marked.parse(markdownText || '');
    const cleanHtml = DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
    });
    container.innerHTML = cleanHtml;
  } catch (err) {
    console.error('Markdown render error:', err);
    container.textContent = 'Error rendering Markdown.';
  }
}

export function bindPreviewLinks(container, onExternalLink) {
  container.addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href) return;
    if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
      event.preventDefault();
      onExternalLink(href);
    }
  });
}
