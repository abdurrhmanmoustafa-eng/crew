import { Fragment, type ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { type Colors, useTheme } from './theme';

// A small Markdown renderer for Bot replies: headings, bold/italic, inline code, code blocks,
// bullet and numbered lists, links and simple tables (shown as rows).

type Block =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string; level: number }
  | { kind: 'li'; text: string; marker: string; indent: number }
  | { kind: 'code'; text: string }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'hr' };

function parse(src: string): Block[] {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: 'p', text: para.join('\n') });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) code.push(lines[i]);
      out.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flush();
      const rows: string[][] = [];
      for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) {
        if (/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) continue; // separator row
        rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      }
      i--;
      out.push({ kind: 'table', rows });
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) { flush(); out.push({ kind: 'h', text: h[2], level: h[1].length }); continue; }
    const li = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) { flush(); out.push({ kind: 'li', text: li[3], marker: /\d/.test(li[2]) ? li[2].replace(')', '.') : '•', indent: Math.min(3, Math.floor(li[1].length / 2)) }); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push({ kind: 'hr' }); continue; }
    if (!line.trim()) { flush(); continue; }
    para.push(line);
  }
  flush();
  return out;
}

/** Inline: **bold**, *italic* / _italic_, `code`, [text](url), bare URLs. */
function inline(text: string, color: string, key: string, s: Styles): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s)]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${n++}`;
    if (t.startsWith('**') || t.startsWith('__')) out.push(<Text key={k} style={{ fontWeight: '700' }}>{inline(t.slice(2, -2), color, k, s)}</Text>);
    else if (t.startsWith('`')) out.push(<Text key={k} style={s.code}>{t.slice(1, -1)}</Text>);
    else if (t.startsWith('[')) {
      const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(t)!;
      out.push(<Text key={k} style={s.link} onPress={() => void Linking.openURL(lm[2])}>{lm[1]}</Text>);
    } else if (t.startsWith('http')) out.push(<Text key={k} style={s.link} onPress={() => void Linking.openURL(t)}>{t}</Text>);
    else out.push(<Text key={k} style={{ fontStyle: 'italic' }}>{t.slice(1, -1)}</Text>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text, color, size = 16 }: { text: string; color?: string; size?: number }) {
  const { C, s } = useTheme(makeStyles);
  color ??= C.text;
  const blocks = parse(text);
  const base = { color, fontSize: size, lineHeight: size * 1.4 };
  return (
    <View style={{ gap: 6 }}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'h':
            return <Text key={i} style={[base, { fontWeight: '700', fontSize: size + (b.level <= 2 ? 3 : 1) }]}>{inline(b.text, color, `h${i}`, s)}</Text>;
          case 'li':
            return (
              <View key={i} style={{ flexDirection: 'row', paddingLeft: b.indent * 14, gap: 6 }}>
                <Text style={[base, { minWidth: 14 }]}>{b.marker}</Text>
                <Text style={[base, { flex: 1 }]}>{inline(b.text, color, `l${i}`, s)}</Text>
              </View>
            );
          case 'code':
            return <Text key={i} style={s.codeBlock}>{b.text}</Text>;
          case 'table':
            return (
              <View key={i} style={s.table}>
                {b.rows.map((r, ri) => (
                  <View key={ri} style={[s.tr, ri === 0 && { backgroundColor: 'rgba(0,0,0,0.04)' }]}>
                    {r.map((cell, ci) => (
                      <Text key={ci} style={[base, s.td, { fontSize: size - 2 }, ri === 0 && { fontWeight: '700' }]}>{inline(cell, color, `t${i}${ri}${ci}`, s)}</Text>
                    ))}
                  </View>
                ))}
              </View>
            );
          case 'hr':
            return <View key={i} style={s.hr} />;
          default:
            return (
              <Text key={i} style={base}>
                {b.text.split('\n').map((ln, li) => (
                  <Fragment key={li}>
                    {li > 0 ? '\n' : ''}
                    {inline(ln, color, `p${i}-${li}`, s)}
                  </Fragment>
                ))}
              </Text>
            );
        }
      })}
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (C: Colors) => StyleSheet.create({
  code: { fontFamily: 'monospace', backgroundColor: C.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)', fontSize: 14 },
  codeBlock: { fontFamily: 'monospace', fontSize: 13, color: C.text, backgroundColor: C.surface2, borderRadius: 12, padding: 12 },
  link: { color: C.dark ? '#8AB4FF' : '#2563EB', textDecorationLine: 'underline' },
  table: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border, overflow: 'hidden' },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  td: { flex: 1, paddingHorizontal: 8, paddingVertical: 6 },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: C.border, marginVertical: 4 },
});
