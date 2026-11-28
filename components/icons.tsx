// Toolbar icons: 24x24 grid, 2px round strokes, drawn in currentColor.
// Each icon is drawn to read as the feature it names, and the set shares one stroke weight.

const svgProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** A bold B. */
export function BoldIcon() {
  return (
    <svg {...svgProps}>
      <g transform="translate(0 0.2)">
      <path d="M6.5 4.5h6.5a3.5 3.5 0 0 1 0 7H6.5zM6.5 11.5h7.5a3.8 3.8 0 0 1 0 7.6H6.5z" strokeWidth={3.2} />
      </g>
    </svg>
  );
}

/** A slanted I. */
export function ItalicIcon() {
  return (
    <svg {...svgProps}>
      <path d="M19 4h-9M14 20H5M15 4 9 20" />
    </svg>
  );
}

/** A U with a line under it. */
export function UnderlineIcon() {
  return (
    <svg {...svgProps}>
      <path d="M6 4v6a6 6 0 0 0 12 0V4" />
      <path d="M4 20.5h16" />
    </svg>
  );
}

/** An S with a line through it. */
export function StrikethroughIcon() {
  return (
    <svg {...svgProps}>
      <g transform="translate(0 0.9)">
      <path d="M16.5 7.5c0-2-1.9-3-4.5-3s-4.5 1.1-4.5 3c0 4.5 9 2.5 9 7 0 2-1.9 3.2-4.5 3.2s-4.5-1.2-4.5-3.2" />
      <path d="M4 12h16" />
      </g>
    </svg>
  );
}

/** A small "x" with a lowered "2": subscript. The x is centred on the icon's middle line. */
export function SubscriptIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3 8.5l6.5 7M9.5 8.5 3 15.5" />
      <path d="M15 16.6a1.6 1.6 0 0 1 3.2 0c0 1.1-3.2 2-3.2 4.2h3.4" />
    </svg>
  );
}

/** A small "x" with a raised "2": superscript. The x is centred on the icon's middle line. */
export function SuperscriptIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3 8.5l6.5 7M9.5 8.5 3 15.5" />
      <path d="M15 4.4a1.6 1.6 0 0 1 3.2 0c0 1.1-3.2 2-3.2 4.2h3.4" />
    </svg>
  );
}

/** "H" then a small "1": heading 1. */
export function Heading1Icon() {
  return (
    <svg {...svgProps}>
      <path d="M3 5v14M11 5v14M3 12h8" />
      <path d="M15.6 9.6l1.6-1.4V15.5" />
    </svg>
  );
}

/** "H" then a small "2": heading 2. */
export function Heading2Icon() {
  return (
    <svg {...svgProps}>
      <path d="M3 5v14M11 5v14M3 12h8" />
      <path d="M15 10.1a1.9 1.9 0 0 1 3.8 0c0 1.3-3.8 2.4-3.8 5.4h3.8" />
    </svg>
  );
}

/** Dots with lines beside them: a bulleted list. */
export function BulletListIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" strokeWidth={3} />
      <path d="M8.5 6H21M8.5 12H21M8.5 18H21" />
    </svg>
  );
}

/** "1", "2", "3" beside lines: a numbered list. */
export function NumberedListIcon() {
  return (
    <svg {...svgProps}>
      <g transform="translate(0 0.5)">
      <path d="M3.5 3.5 4.6 2.5v5" strokeWidth={1.8} />
      <path d="M3.3 10.6a1.1 1.1 0 0 1 2.2 0c0 .9-2.2 1.5-2.2 3.4h2.3" strokeWidth={1.8} />
      <path d="M3.3 17.2a1.1 1.1 0 0 1 2.1.1 1.1 1.1 0 0 1-1 1.1 1.2 1.2 0 0 1 1.1 1.2 1.2 1.2 0 0 1-2.3.1" strokeWidth={1.8} />
      <path d="M9 5h12M9 12h12M9 19h12" />
      </g>
    </svg>
  );
}

/** A ticked box and an empty box, each with a line beside it: a checklist. */
export function ChecklistIcon() {
  return (
    <svg {...svgProps}>
      <rect x="3" y="4" width="6" height="6" rx="1.2" />
      <path d="m4.3 7 1.3 1.3 2.2-2.4" strokeWidth={1.7} />
      <rect x="3" y="14" width="6" height="6" rx="1.2" />
      <path d="M13 7h8M13 17h8" />
    </svg>
  );
}

/** A bar down the left with lines of text beside it: a block quote. */
export function QuoteIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 4.5v15" strokeWidth={2.6} />
      <path d="M9.5 8.5h10.5M9.5 12h10.5M9.5 15.5h6.5" />
    </svg>
  );
}

/** Angle brackets around a slash: code. */
export function CodeIcon() {
  return (
    <svg {...svgProps}>
      <path d="M8 7.5 3.5 12 8 16.5M16 7.5l4.5 4.5-4.5 4.5M14 4.5l-4 15" />
    </svg>
  );
}

/** Two blocks of text with a bold line between them: a horizontal rule. */
export function HorizontalRuleIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 5.5h16M4 18.5h16" strokeWidth={1.6} opacity={0.55} />
      <path d="M2.5 12h19" strokeWidth={2.6} />
    </svg>
  );
}

/** A chain link: link. */
export function LinkIcon() {
  return (
    <svg {...svgProps}>
      <path d="M10 13.5a4.5 4.5 0 0 0 6.4.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" />
      <path d="M14 10.5a4.5 4.5 0 0 0-6.4-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />
    </svg>
  );
}

/** A grid of rows and columns: a table. */
export function TableIcon() {
  return (
    <svg {...svgProps} strokeWidth={1.8}>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M3 9.3h18M3 14.7h18M9 4v16M15 4v16" />
    </svg>
  );
}

/** An arrow curving back to the left: undo. */
export function UndoIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6.7 3L3 13" />
    </svg>
  );
}

/** An arrow curving forward to the right: redo. */
export function RedoIcon() {
  return (
    <svg {...svgProps}>
      <path d="M21 7v6h-6" />
      <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6.7 3L21 13" />
    </svg>
  );
}

/** Lines that start at the left edge: align left. */
export function AlignLeftIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3 6h18M3 12h12M3 18h16" />
    </svg>
  );
}

/** Lines centred on the middle: align centre. */
export function AlignCenterIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3 6h18M7 12h10M5 18h14" />
    </svg>
  );
}

/** Lines that end at the right edge: align right. */
export function AlignRightIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3 6h18M9 12h12M7 18h14" />
    </svg>
  );
}

/** A trash can with a lid: delete. */
export function TrashIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3.5 6.5h17M9 6.5V4.5h6v2M5.5 6.5l1 13.5h11l1-13.5M10 10.5v6M14 10.5v6" />
    </svg>
  );
}

/** A box with an arrow leaving it: open in a new tab. */
export function ExternalLinkIcon() {
  return (
    <svg {...svgProps}>
      <path d="M14 4h6v6M20 4 10 14" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

/** Two overlapping sheets: copy. */
export function CopyIcon() {
  return (
    <svg {...svgProps}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}

/** A pencil: edit. */
export function PencilIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}

/** A broken chain: remove the link. */
export function UnlinkIcon() {
  return (
    <svg {...svgProps}>
      <path d="M18.8 13.4l1.6-1.6a4.5 4.5 0 0 0-6.4-6.4l-1.6 1.6M5.2 10.6l-1.6 1.6a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6" />
      <path d="M3 3l18 18" />
    </svg>
  );
}

/** A tick: done. */
export function CheckIcon() {
  return (
    <svg {...svgProps}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

