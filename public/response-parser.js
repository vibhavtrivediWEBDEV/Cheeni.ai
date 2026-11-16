/**
 * Response Parser Utility
 * Parses AI responses with Markdown code blocks into structured blocks
 * Supports streaming updates safely
 */

/**
 * Parse AI response text into structured blocks
 * @param {string} text - Raw AI response text
 * @returns {Array} - Array of {type: 'text'|'code', content: string, language?: string}
 */
function parseAIResponse(text) {
  if (!text || typeof text !== 'string') {
    return [];
  }

  const blocks = [];

  // Regex to match fenced code blocks with optional language
  // Matches: ```lang\ncode\n``` or ```\ncode\n```
  const codeBlockRegex = /```(\w*)\n?([\s\S]*?)```/g;

  let lastIndex = 0;
  let match;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    // Add text before the code block (if any)
    const textBefore = text.slice(lastIndex, match.index).trim();
    if (textBefore) {
      blocks.push({
        type: 'text',
        content: textBefore
      });
    }

    // Add the code block
    const language = match[1] || detectLanguage(match[2]) || '';
    const codeContent = match[2].trim();

    if (codeContent) {
      const block = {
        type: 'code',
        content: codeContent, // Preserve raw code content
        language: language
      };
      // Surface Mermaid diagrams explicitly for downstream routing.
      if (language === 'mermaid') {
        block.isMermaid = true;
        block.diagramType = detectMermaidDiagramType(codeContent);
      }
      blocks.push(block);
    }

    lastIndex = match.index + match[0].length;
  }

  // Add any remaining text after the last code block
  const remainingText = text.slice(lastIndex).trim();
  if (remainingText) {
    // Check if remaining text has incomplete code fence
    const incompleteFenceMatch = remainingText.match(/```(\w*)\n?([\s\S]*)$/);

    if (incompleteFenceMatch) {
      // Has incomplete fence - extract the code part
      const codePart = incompleteFenceMatch[2].trim();
      if (codePart) {
        const language = incompleteFenceMatch[1] || '';
        blocks.push({
          type: 'code',
          content: codePart,
          language: language,
          incomplete: true
        });
      }

      // Text before the incomplete fence
      const textBeforeFence = remainingText.slice(0, incompleteFenceMatch.index).trim();
      if (textBeforeFence) {
        blocks.push({
          type: 'text',
          content: textBeforeFence
        });
      }
    } else {
      blocks.push({
        type: 'text',
        content: remainingText
      });
    }
  }

  // Process text blocks to attach light metadata (kept for backward-compat;
  // renderers may or may not use hasInlineCode/hasList)
  return blocks.map(block => {
    if (block.type === 'text') {
      return processTextBlock(block);
    }
    return block;
  });
}

/**
 * Process text block to detect inline code, lists, etc.
 * @param {Object} block - Text block
 * @returns {Object} - Processed block
 */
function processTextBlock(block) {
  return {
    ...block,
    hasInlineCode: /`[^`]+`/.test(block.content),
    hasList: /^[\s]*[-*+]\s/.test(block.content) || /^[\s]*\d+\.\s/.test(block.content),
    content: block.content
  };
}

/**
 * Detect programming language from code content
 * @param {string} code - Code content
 * @returns {string} - Detected language or empty string
 */
function detectLanguage(code) {
  if (!code || typeof code !== 'string') return '';

  // Simple heuristics for common languages
  const patterns = [
    { lang: 'javascript', test: /(const|let|var|function|=>|console\.log)/ },
    { lang: 'python', test: /(def |import |from |class |print\(|if __name__)/ },
    { lang: 'java', test: /(public class|private |void |System\.out\.println)/ },
    { lang: 'cpp', test: /(#include|std::|cout|cin|int main\(\))/ },
    { lang: 'c', test: /(printf|#include|int main\(\))/ },
    { lang: 'csharp', test: /(using System|namespace |class Program|Console\.Write)/ },
    { lang: 'go', test: /(package main|func main|fmt\.Print|import "fmt")/ },
    { lang: 'rust', test: /(fn main|let mut|println!|use std::)/ },
    { lang: 'ruby', test: /(def |end|puts |require |class )/ },
    { lang: 'php', test: /(<\?php|echo |function |class )/ },
    { lang: 'swift', test: /(import Foundation|func |var |let |print\()/ },
    { lang: 'kotlin', test: /(fun main|println\(|val |var )/ },
    { lang: 'typescript', test: /(interface |type |: string|: number|: boolean)/ },
    { lang: 'html', test: /(<!DOCTYPE|<html|<head|<body|<div)/ },
    { lang: 'css', test: /(@import|\.class|#id|{[\s\S]*:.*;[\s\S]*})/ },
    { lang: 'json', test: /^\s*[\[{]/ },
    { lang: 'yaml', test: /^\s*[\w-]+:\s/ },
    { lang: 'bash', test: /(^#!\/bin\/bash|^echo |npm |yarn |git )/ },
    { lang: 'sql', test: /(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|CREATE TABLE)/i },
  ];

  for (const pattern of patterns) {
    if (pattern.test.test(code)) {
      return pattern.lang;
    }
  }

  return '';
}

/**
 * Detect Mermaid diagram type from the first line (best-effort).
 * @param {string} mermaidSrc - Mermaid source.
 * @returns {string|null} - Diagram type label or null.
 */
function detectMermaidDiagramType(mermaidSrc) {
  if (!mermaidSrc) return null;
  const firstLine = mermaidSrc.trim().split('\n')[0].toLowerCase();
  if (!firstLine) return null;

  if (firstLine.startsWith('flowchart') || firstLine.startsWith('graph')) return 'Flowchart';
  if (firstLine.startsWith('sequencediagram')) return 'Sequence';
  if (firstLine.startsWith('classdiagram')) return 'Class';
  if (firstLine.startsWith('statediagram')) return 'State';
  if (firstLine.startsWith('erdiagram')) return 'ER';
  if (firstLine.startsWith('journey')) return 'Journey';
  if (firstLine.startsWith('gantt')) return 'Gantt';
  if (firstLine.startsWith('pie')) return 'Pie';
  if (firstLine.startsWith('mindmap')) return 'Mindmap';
  if (firstLine.startsWith('gitgraph')) return 'Git';
  return null;
}

/**
 * Escape HTML entities to prevent XSS (for text content only)
 * @param {string} text - Text to escape
 * @returns {string} - Escaped text
 */
function escapeHtml(text) {
  if (!text) return '';

  return text.replace(/[&<>'"]/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  })[character]);
}

/**
 * Unescape HTML entities (for code blocks)
 * @param {string} text - Text with HTML entities
 * @returns {string} - Unescaped text
 */
function unescapeHtml(text) {
  if (!text) return '';

  const textarea = document.createElement('textarea');
  textarea.innerHTML = text;
  return textarea.value;
}

// ---------------------------------------------------------------------------
// UPDATED: hardened inline pipeline
// ---------------------------------------------------------------------------

// Only these URL schemes are allowed to become clickable links. Anything
// else (javascript:, data:, vbscript:, bare text with no scheme, etc.)
// is left as literal, escaped text instead of being turned into an <a>.
const SAFE_URL_PATTERN = /^(https?:|mailto:)/i;

/**
 * Strip any literal HTML tags the model may have emitted. This runs before
 * escaping so that e.g. "<script>alert(1)</script>" collapses to the plain
 * text "alert(1)" rather than surviving as markup.
 * @param {string} text
 * @returns {string}
 */
function stripRawHtml(text) {
  return text.replace(/<[^>]*>/g, '');
}

/**
 * Safe inline-markdown processor shared by every block type (paragraphs,
 * headings, list items, blockquotes). Order matters:
 *   1. strip literal HTML tags
 *   2. escape entities
 *   3. pull inline code spans out into placeholders so nothing below can
 *      mangle their contents
 *   4. bold, then italic (word-boundary aware, so `snake_case_names`
 *      survive untouched)
 *   5. links, protocol-allowlisted
 *   6. put the code spans back as real <code> elements
 * @param {string} rawText - a single logical line/segment of source text
 * @returns {string} - safe HTML fragment
 */
function processInline(rawText) {
  if (!rawText) return '';

  let text = escapeHtml(stripRawHtml(rawText));

  // Protect inline code from every transform below.
  const codeSpans = [];
  text = text.replace(/`([^`\n]+)`/g, (_, code) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(code); // already escaped above
    return token;
  });

  // Bold: **text** or __text__
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');

  // Italic: *text* (asterisk form has no word-boundary problem)
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  // Italic: _text_ — only when the underscores are NOT touching a word
  // character, so identifiers like worker_threads_module are left alone.
  text = text.replace(/(^|[^\w])_([^_\n]+)_(?![\w])/g, '$1<em>$2</em>');

  // Links: [label](url) — only http(s)/mailto survive as real links.
  text = text.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (whole, label, url) => {
    const cleanUrl = url.trim();
    if (!SAFE_URL_PATTERN.test(cleanUrl)) {
      return whole; // leave the literal, already-escaped text as-is
    }
    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });

  // Restore protected code spans as real inline-code elements.
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) =>
    `<code class="inline-code">${codeSpans[Number(idx)]}</code>`
  );

  return text;
}

/**
 * Public, standalone inline-code helper retained for backward compatibility
 * with any caller that used the old signature directly.
 * @param {string} text
 * @param {boolean} alreadyEscaped
 * @returns {string}
 */
function processInlineCode(text, alreadyEscaped = false) {
  if (!text) return '';
  const escaped = alreadyEscaped ? text : escapeHtml(text);
  return escaped.replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>');
}

/**
 * Parse a run of list lines (starting at `startIndex`) into a (possibly
 * nested) <ul>/<ol> tree, based on leading-whitespace indentation.
 * @param {string[]} lines
 * @param {number} startIndex
 * @returns {{html: string, nextIndex: number}}
 */
function parseList(lines, startIndex) {
  function matchItem(line) {
    const m = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (!m) return null;
    return { indent: m[1].length, ordered: /\d+\./.test(m[2]), content: m[3] };
  }

  let i = startIndex;

  function parseLevel(indent) {
    const items = [];
    while (i < lines.length) {
      const parsed = matchItem(lines[i]);
      if (!parsed || parsed.indent < indent) break;

      if (parsed.indent > indent) {
        if (items.length === 0) break; // malformed indentation, bail out gracefully
        items[items.length - 1].children = parseLevel(parsed.indent);
        continue;
      }

      items.push({ ordered: parsed.ordered, content: parsed.content, children: null });
      i++;
    }
    return items;
  }

  function render(items) {
    if (!items.length) return '';
    const tag = items[0].ordered ? 'ol' : 'ul';
    const inner = items
      .map(item => `<li>${processInline(item.content)}${item.children ? render(item.children) : ''}</li>`)
      .join('');
    return `<${tag}>${inner}</${tag}>`;
  }

  const baseIndent = matchItem(lines[startIndex]).indent;
  const items = parseLevel(baseIndent);
  return { html: render(items), nextIndex: i };
}

/**
 * Process a full Markdown-ish response into safe HTML. Line-based block
 * parser: blank lines separate paragraphs; headings, lists, blockquotes and
 * horizontal rules are recognized as their own blocks; everything else is
 * grouped into paragraphs with single newlines preserved as <br>.
 * @param {string} text - Text with markdown
 * @returns {string} - HTML string
 */
function processMarkdown(text) {
  if (!text) return '';

  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const htmlParts = [];
  let paragraphBuffer = [];

  function flushParagraph() {
    if (paragraphBuffer.length) {
      const inner = paragraphBuffer.map(processInline).join('<br>');
      if (inner.trim()) htmlParts.push(`<p>${inner}</p>`);
      paragraphBuffer = [];
    }
  }

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Blank line: paragraph break.
    if (trimmed === '') {
      flushParagraph();
      i++;
      continue;
    }

    // Horizontal rule: ---, ***, ___ (3+ chars, nothing else on the line).
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph();
      htmlParts.push('<hr>');
      i++;
      continue;
    }

    // Heading: # / ## / ### (### clamps anything deeper, so #### degrades
    // gracefully to h3 instead of leaking stray '#' characters).
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      const level = Math.min(headingMatch[1].length, 3);
      htmlParts.push(`<h${level}>${processInline(headingMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote: consecutive lines starting with '>'.
    if (/^>\s?/.test(trimmed)) {
      flushParagraph();
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      htmlParts.push(`<blockquote>${quoteLines.map(processInline).join('<br>')}</blockquote>`);
      continue;
    }

    // List item (unordered or ordered), with basic nesting support.
    if (/^(\s*)([-*+]|\d+\.)\s+/.test(line)) {
      flushParagraph();
      const { html, nextIndex } = parseList(lines, i);
      htmlParts.push(html);
      i = nextIndex;
      continue;
    }

    // Default: accumulate into the current paragraph.
    paragraphBuffer.push(line);
    i++;
  }

  flushParagraph();
  return htmlParts.join('');
}

const ResponseParser = {
  parseAIResponse,
  processMarkdown,
  processInlineCode,
  detectLanguage,
  escapeHtml,
  unescapeHtml
};

// Export for Electron renderer pages and module consumers.
if (typeof window !== 'undefined') window.ResponseParser = ResponseParser;
if (typeof module !== 'undefined') module.exports = ResponseParser;
