import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, radius } from '../theme';

function formatLatexExpression(expr: string): string {
  return expr
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\mathbf\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1) / ($2)')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\approx/g, '≈')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\pm/g, '±')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\%/g, '%')
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/\\,/g, ' ')
    .replace(/\\;/g, ' ')
    .replace(/\{|\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderInlineSegments(text: string, isUser: boolean) {
  // Split inline LaTeX ($...$) and bold (**...**)
  const regex = /(\$[^$\n]+\$|\*\*[^*\n]+\*\*)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const cleanMath = formatLatexExpression(part.slice(1, -1));
      return (
        <Text
          key={idx}
          style={[
            styles.inlineMath,
            isUser && { color: colors.lime, backgroundColor: 'rgba(255,255,255,0.12)' },
          ]}
        >
          {' '}
          {cleanMath}{' '}
        </Text>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Text
          key={idx}
          style={[styles.boldText, isUser && { color: '#FFFFFF' }]}
        >
          {part.slice(2, -2)}
        </Text>
      );
    }
    return (
      <Text key={idx} style={[styles.bodyText, isUser && { color: '#FFFFFF' }]}>
        {part}
      </Text>
    );
  });
}

export const RichMessage: React.FC<{ content: string; isUser?: boolean }> = ({
  content,
  isUser = false,
}) => {
  // First split out display math blocks $$...$$
  const blocks = content.split(/(\$\$[\s\S]*?\$\$)/g);

  return (
    <View style={styles.container}>
      {blocks.map((block, bIdx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        if (trimmed.startsWith('$$') && trimmed.endsWith('$$')) {
          const formula = formatLatexExpression(trimmed.slice(2, -2));
          return (
            <View key={`math-${bIdx}`} style={styles.mathBlock}>
              <Text style={styles.mathBlockText}>{formula}</Text>
            </View>
          );
        }

        const lines = trimmed.split('\n');
        return (
          <View key={`txt-${bIdx}`} style={{ gap: 5 }}>
            {lines.map((rawLine, lIdx) => {
              const line = rawLine.trim();
              if (!line) return null;

              // Headings (## or ###)
              const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
              if (headingMatch) {
                return (
                  <Text
                    key={lIdx}
                    style={[
                      styles.heading,
                      isUser && { color: colors.lime },
                    ]}
                  >
                    {headingMatch[1].replace(/\*\*/g, '')}
                  </Text>
                );
              }

              // Bullet points (- , * , • )
              const bulletMatch = line.match(/^(?:[-*•])\s+(.+)$/);
              if (bulletMatch) {
                return (
                  <View key={lIdx} style={styles.bulletRow}>
                    <Text
                      style={[
                        styles.bulletDot,
                        isUser && { color: colors.lime },
                      ]}
                    >
                      •
                    </Text>
                    <Text style={styles.bulletContent}>
                      {renderInlineSegments(bulletMatch[1], isUser)}
                    </Text>
                  </View>
                );
              }

              // Numbered lists (1. , 2. )
              const numMatch = line.match(/^(\d+\.)\s+(.+)$/);
              if (numMatch) {
                return (
                  <View key={lIdx} style={styles.bulletRow}>
                    <Text
                      style={[
                        styles.numLabel,
                        isUser && { color: colors.lime },
                      ]}
                    >
                      {numMatch[1]}
                    </Text>
                    <Text style={styles.bulletContent}>
                      {renderInlineSegments(numMatch[2], isUser)}
                    </Text>
                  </View>
                );
              }

              return (
                <Text key={lIdx} style={styles.paragraph}>
                  {renderInlineSegments(line, isUser)}
                </Text>
              );
            })}
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 8 },
  heading: {
    color: colors.teal,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
    letterSpacing: -0.1,
  },
  paragraph: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.text,
  },
  bodyText: {
    color: colors.text,
    fontSize: 13.5,
    lineHeight: 20,
  },
  boldText: {
    color: colors.text,
    fontWeight: '800',
    fontSize: 13.5,
  },
  inlineMath: {
    fontFamily: 'monospace',
    fontWeight: '700',
    fontSize: 12.5,
    color: colors.ink,
    backgroundColor: colors.tealSoft,
    borderRadius: 6,
  },
  mathBlock: {
    backgroundColor: colors.surfaceSoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.teal,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginVertical: 2,
  },
  mathBlockText: {
    fontFamily: 'monospace',
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
    lineHeight: 19,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingLeft: 2,
  },
  bulletDot: {
    color: colors.coral,
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 20,
  },
  numLabel: {
    color: colors.teal,
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 20,
    minWidth: 18,
  },
  bulletContent: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
  },
});
