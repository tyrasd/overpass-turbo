import type {StreamParser} from "@codemirror/language";

/** a language embedded in another one, e.g. MapCSS within `{{style: … }}` */
interface EmbeddedLanguage {
  open: string;
  close: string;
  /** the parser for the embedded text, which is left unstyled if omitted */
  parser?: StreamParser<unknown>;
  /** the token name given to the delimiters */
  delimiterToken: string;
}

interface MultiplexState {
  outer: unknown;
  /** the embedded language the current position is in, if any */
  active: EmbeddedLanguage | null;
  inner: unknown;
}

function copyState<S>(parser: StreamParser<S>, state: S): S {
  if (parser.copyState) return parser.copyState(state);
  if (typeof state !== "object" || state === null) return state;
  const copy = {...state};
  for (const key in copy) {
    const value = copy[key];
    if (Array.isArray(value)) copy[key] = value.slice() as typeof value;
  }
  return copy;
}

/**
 * Combines a parser with languages embedded between delimiters. This is the
 * counterpart to the `multiplexingMode` of CodeMirror 5.
 *
 * The delimiters are recognized everywhere, i.e. also within the comments and
 * strings of the outer language. If several of them match at the same
 * position, the first one wins.
 */
export function multiplex(
  outer: StreamParser<unknown>,
  embedded: EmbeddedLanguage[]
): StreamParser<MultiplexState> {
  return {
    ...outer,
    startState: (indentUnit) => ({
      outer: outer.startState?.(indentUnit) ?? {},
      active: null,
      inner: null
    }),
    copyState: (state) => ({
      outer: copyState(outer, state.outer),
      active: state.active,
      inner: state.active?.parser
        ? copyState(state.active.parser, state.inner)
        : null
    }),
    token(stream, state) {
      const line = stream.string;
      let end = -1;
      if (state.active) {
        end = line.indexOf(state.active.close, stream.pos);
        if (end === stream.pos) {
          const {close, delimiterToken} = state.active;
          stream.match(close);
          state.active = state.inner = null;
          return delimiterToken;
        }
      } else {
        for (const language of embedded) {
          const found = line.indexOf(language.open, stream.pos);
          if (found === stream.pos) {
            stream.match(language.open);
            state.active = language;
            state.inner =
              language.parser?.startState?.(stream.indentUnit) ?? {};
            return language.delimiterToken;
          }
          if (found !== -1 && (end === -1 || found < end)) end = found;
        }
      }
      // hide everything from the next delimiter on from the actual parser
      if (end !== -1) stream.string = line.slice(0, end);
      try {
        if (!state.active) return outer.token(stream, state.outer);
        if (state.active.parser)
          return state.active.parser.token(stream, state.inner);
        stream.skipToEnd();
        return null;
      } finally {
        stream.string = line;
      }
    },
    blankLine(state, indentUnit) {
      if (state.active)
        state.active.parser?.blankLine?.(state.inner, indentUnit);
      else outer.blankLine?.(state.outer, indentUnit);
    },
    indent(state, textAfter, context) {
      const [parser, inner] = state.active
        ? [state.active.parser, state.inner]
        : [outer, state.outer];
      return parser?.indent?.(inner, textAfter, context) ?? null;
    }
  };
}
