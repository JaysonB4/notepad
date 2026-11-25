import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";

/** Opening characters and the closing character that goes with each. */
const PAIRS: Record<string, string> = { "(": ")", "{": "}", "[": "]", '"': '"', "<": ">" };
const CLOSERS = new Set(Object.values(PAIRS));

/**
 * Like a code editor: typing an opening bracket or quote also inserts its closing partner, with
 * the cursor between them. Typing the closing character when it is already next just steps over
 * it. With text selected, typing an opening character wraps the selection. Backspace between an
 * empty pair removes both halves.
 *
 * A pair is only added when the next character is the end of the line, a space, or a closing
 * character, so typing inside a word (for example "don't" or "a(b") is left alone.
 */
export const AutoPair = Extension.create({
  name: "autoPair",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("autoPair"),
        props: {
          handleTextInput(view, from, to, text) {
            const { state } = view;
            const $from = state.doc.resolve(from);
            const nextChar = $from.parent.textBetween(
              $from.parentOffset,
              Math.min($from.parentOffset + 1, $from.parent.content.size),
              "\n",
            );

            // Typing a closing character that is already next: step over it instead of adding another.
            if (from === to && CLOSERS.has(text) && nextChar === text) {
              view.dispatch(state.tr.setSelection(TextSelectionAt(state.doc, from + 1, from + 1)));
              return true;
            }

            const close = PAIRS[text];
            if (!close) return false;

            // Wrap a selection in the pair, keeping the wrapped text selected.
            if (from !== to) {
              const selected = state.doc.textBetween(from, to, "\n");
              const tr = state.tr.insertText(text + selected + close, from, to);
              tr.setSelection(TextSelectionAt(tr.doc, from + 1, from + 1 + selected.length));
              view.dispatch(tr);
              return true;
            }

            // Only pair where it won't get in the way of the text that follows.
            const atBoundary = nextChar === "" || /\s/.test(nextChar) || CLOSERS.has(nextChar);
            if (!atBoundary) return false;

            const tr = state.tr.insertText(text + close, from, to);
            tr.setSelection(TextSelectionAt(tr.doc, from + 1, from + 1));
            view.dispatch(tr);
            return true;
          },
          handleKeyDown(view, event) {
            if (event.key !== "Backspace") return false;
            const { state } = view;
            const { $from, empty } = state.selection;
            if (!empty || $from.parentOffset === 0 || $from.parentOffset >= $from.parent.content.size) return false;
            const before = $from.parent.textBetween($from.parentOffset - 1, $from.parentOffset, "\n");
            const after = $from.parent.textBetween($from.parentOffset, $from.parentOffset + 1, "\n");
            if (PAIRS[before] !== after || !PAIRS[before]) return false;
            view.dispatch(state.tr.delete($from.pos - 1, $from.pos + 1));
            return true;
          },
        },
      }),
    ];
  },
});

/** A text selection between two positions, clamped to the document. */
function TextSelectionAt(doc: PMNode, from: number, to: number) {
  return TextSelection.create(doc, from, to);
}
