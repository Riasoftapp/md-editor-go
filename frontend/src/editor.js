import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, bracketMatching, syntaxHighlighting } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';

const lightHighlight = HighlightStyle.define([
  { tag: t.heading1, fontWeight: '700', fontSize: '1.35em', color: '#1d4ed8' },
  { tag: t.heading2, fontWeight: '700', fontSize: '1.2em', color: '#1d4ed8' },
  { tag: t.heading3, fontWeight: '700', fontSize: '1.1em', color: '#2563eb' },
  { tag: t.heading, fontWeight: '700', color: '#2563eb' },
  { tag: t.strong, fontWeight: '700', color: '#0f172a' },
  { tag: t.emphasis, fontStyle: 'italic', color: '#334155' },
  { tag: t.strikethrough, textDecoration: 'line-through', color: '#64748b' },
  { tag: t.link, color: '#0284c7', textDecoration: 'underline' },
  { tag: t.url, color: '#0369a1' },
  { tag: t.monospace, color: '#be123c', backgroundColor: 'rgba(15, 23, 42, 0.06)' },
  { tag: t.quote, color: '#475569', fontStyle: 'italic' },
  { tag: t.keyword, color: '#7c3aed' },
  { tag: t.string, color: '#15803d' },
  { tag: t.number, color: '#b45309' },
  { tag: t.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: t.meta, color: '#64748b' },
]);

const darkHighlight = HighlightStyle.define([
  { tag: t.heading1, fontWeight: '700', fontSize: '1.35em', color: '#60a5fa' },
  { tag: t.heading2, fontWeight: '700', fontSize: '1.2em', color: '#60a5fa' },
  { tag: t.heading3, fontWeight: '700', fontSize: '1.1em', color: '#93c5fd' },
  { tag: t.heading, fontWeight: '700', color: '#93c5fd' },
  { tag: t.strong, fontWeight: '700', color: '#f8fafc' },
  { tag: t.emphasis, fontStyle: 'italic', color: '#cbd5e1' },
  { tag: t.strikethrough, textDecoration: 'line-through', color: '#94a3b8' },
  { tag: t.link, color: '#38bdf8', textDecoration: 'underline' },
  { tag: t.url, color: '#7dd3fc' },
  { tag: t.monospace, color: '#fda4af', backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  { tag: t.quote, color: '#94a3b8', fontStyle: 'italic' },
  { tag: t.keyword, color: '#c084fc' },
  { tag: t.string, color: '#4ade80' },
  { tag: t.number, color: '#fbbf24' },
  { tag: t.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: t.meta, color: '#94a3b8' },
]);

function buildTheme(isDark) {
  return [
    EditorView.theme(
      {
        '&': {
          backgroundColor: 'var(--surface)',
          color: 'var(--text)',
          height: '100%',
        },
        '.cm-content': {
          caretColor: 'var(--accent)',
          padding: '14px 12px',
          lineHeight: '1.6',
        },
        '.cm-gutters': {
          backgroundColor: 'var(--surface-2)',
          color: 'var(--text-muted)',
          borderRight: '1px solid var(--border)',
        },
        '.cm-activeLineGutter': {
          backgroundColor: 'var(--surface-hover)',
          color: 'var(--text)',
        },
        '.cm-activeLine': {
          backgroundColor: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)',
        },
        '&.cm-focused .cm-cursor': {
          borderLeftColor: 'var(--accent)',
        },
        '&.cm-focused .cm-selectionBackground, ::selection': {
          backgroundColor: isDark ? 'rgba(59, 130, 246, 0.35)' : 'rgba(37, 99, 235, 0.2)',
        },
        '.cm-panels': {
          backgroundColor: 'var(--surface-2)',
          color: 'var(--text)',
          borderColor: 'var(--border)',
        },
        '.cm-textfield': {
          backgroundColor: 'var(--surface)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          borderRadius: '4px',
        },
        '.cm-button': {
          backgroundImage: 'none',
          backgroundColor: 'var(--surface)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          borderRadius: '4px',
        },
      },
      { dark: isDark }
    ),
    syntaxHighlighting(isDark ? darkHighlight : lightHighlight),
  ];
}

export class MarkdownCodeEditor {
  constructor(hostEl, { onChange, isDark = false }) {
    this.hostEl = hostEl;
    this.onChange = onChange;
    this.isDark = isDark;
    this.themeCompartment = new Compartment();
    this.suppressChange = false;

    this.view = new EditorView({
      state: this.createState(''),
      parent: hostEl,
    });
  }

  createState(docText) {
    return EditorState.create({
      doc: docText || '',
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        rectangularSelection(),
        crosshairCursor(),
        bracketMatching(),
        closeBrackets(),
        highlightSelectionMatches(),
        search({ top: true }),
        EditorView.lineWrapping,
        markdown({ base: markdownLanguage }),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        this.themeCompartment.of(buildTheme(this.isDark)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !this.suppressChange) {
            this.onChange(update.state.doc.toString());
          }
        }),
      ],
    });
  }

  setState(state) {
    this.suppressChange = true;
    this.view.setState(state);
    this.view.dispatch({
      effects: this.themeCompartment.reconfigure(buildTheme(this.isDark)),
    });
    this.suppressChange = false;
  }

  getState() {
    return this.view.state;
  }

  getValue() {
    return this.view.state.doc.toString();
  }

  setTheme(isDark) {
    this.isDark = isDark;
    this.view.dispatch({
      effects: this.themeCompartment.reconfigure(buildTheme(isDark)),
    });
  }

  focus() {
    this.view.focus();
  }

  openSearch() {
    openSearchPanel(this.view);
  }

  wrapSelection(before, after = before, placeholder = 'text') {
    const { state } = this.view;
    const range = state.selection.main;
    const selected = state.sliceDoc(range.from, range.to) || placeholder;
    const insert = `${before}${selected}${after}`;
    this.view.dispatch({
      changes: { from: range.from, to: range.to, insert },
      selection: {
        anchor: range.from + before.length,
        head: range.from + before.length + selected.length,
      },
    });
    this.view.focus();
  }

  prefixLines(prefix) {
    const { state } = this.view;
    const range = state.selection.main;
    const startLine = state.doc.lineAt(range.from);
    const endLine = state.doc.lineAt(range.to);
    const changes = [];
    for (let lineNo = startLine.number; lineNo <= endLine.number; lineNo++) {
      const line = state.doc.line(lineNo);
      changes.push({ from: line.from, to: line.from, insert: prefix });
    }
    this.view.dispatch({ changes });
    this.view.focus();
  }

  insertSnippet(text) {
    const { state } = this.view;
    const range = state.selection.main;
    this.view.dispatch({
      changes: { from: range.from, to: range.to, insert: text },
      selection: { anchor: range.from + text.length },
    });
    this.view.focus();
  }

  applyFormat(type) {
    switch (type) {
      case 'h1':
        this.prefixLines('# ');
        break;
      case 'h2':
        this.prefixLines('## ');
        break;
      case 'h3':
        this.prefixLines('### ');
        break;
      case 'bold':
        this.wrapSelection('**', '**', 'bold text');
        break;
      case 'italic':
        this.wrapSelection('*', '*', 'italic text');
        break;
      case 'strike':
        this.wrapSelection('~~', '~~', 'strikethrough');
        break;
      case 'code':
        this.wrapSelection('`', '`', 'code');
        break;
      case 'codeblock':
        this.wrapSelection('\n```\n', '\n```\n', 'code here');
        break;
      case 'ul':
        this.prefixLines('- ');
        break;
      case 'ol':
        this.prefixLines('1. ');
        break;
      case 'task':
        this.prefixLines('- [ ] ');
        break;
      case 'quote':
        this.prefixLines('> ');
        break;
      case 'link':
        this.wrapSelection('[', '](https://)', 'link text');
        break;
      case 'table':
        this.insertSnippet('\n| Column 1 | Column 2 |\n| -------- | -------- |\n| Cell 1   | Cell 2   |\n');
        break;
      case 'hr':
        this.insertSnippet('\n---\n');
        break;
      case 'find':
        this.openSearch();
        break;
    }
  }
}
