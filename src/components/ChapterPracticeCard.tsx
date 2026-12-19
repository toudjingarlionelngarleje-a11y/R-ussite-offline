import React, { useMemo } from 'react';
import { CHAPTERS, COURSES, SUBJECTS, useApp } from '../context/AppContext';
import {
  buildChapterPracticeGuide,
  PracticeGuide,
  wrapPracticeText,
} from '../lib/chapterPracticeGuide';
// v80.22 — accès indexés au catalogue (chapitre, cours, fiche).
import { chapterById, coursesOfChapter, fichesOfChapter } from '../data/catalogueIndex';

interface Props {
  chapterId: string;
  /** Rendu compact (fiche) ou complet (lecteur de cours). */
  compact?: boolean;
}

const WIDTH = 720;
const HEIGHT = 566;

const textLines = (
  text: string,
  maxChars: number,
  maxLines: number,
  x: number,
  y: number,
  lineHeight: number,
  fill: string,
  keyPrefix: string,
  fontSize = 9.5
) =>
  wrapPracticeText(text, maxChars, maxLines).map((line, index) => (
    <text
      key={`${keyPrefix}-${index}`}
      x={x}
      y={y + index * lineHeight}
      fontSize={fontSize}
      fill={fill}
    >
      {line}
    </text>
  ));

const PracticeSvg: React.FC<{ guide: PracticeGuide; accent: string }> = ({ guide, accent }) => {
  const titleLines = wrapPracticeText(guide.title, 56, 2);
  const headerHeight = titleLines.length > 1 ? 92 : 78;
  const leftX = 16;
  const leftY = headerHeight + 14;
  const leftW = 332;
  const leftH = 300;
  const rightX = 364;
  const rightW = WIDTH - rightX - 16;
  const pitfallsY = leftY + 172;
  const pitfallsH = leftY + leftH - pitfallsY;
  const checkY = leftY + leftH + 14;
  const checkH = HEIGHT - checkY - 14;
  const columnWidth = (WIDTH - 32) / 3;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Illustration pratique — ${guide.title}`}
      className="w-full rounded-xl bg-white"
    >
      <title>{`Illustration pratique — ${guide.title}`}</title>
      <rect x="0" y="0" width={WIDTH} height={headerHeight} rx="12" fill={accent} />
      {titleLines.map((line, index) => (
        <text
          key={`title-${index}`}
          x="20"
          y={30 + index * 22}
          fontSize="15"
          fontWeight="bold"
          fill="#FFFFFF"
        >
          {line}
        </text>
      ))}
      <text x="20" y={headerHeight - 16} fontSize="10" fill="#E0E7FF">
        Illustration pratique du chapitre — démarche, notions, pièges et vérification
      </text>

      {/* Démarche en quatre temps */}
      <rect x={leftX} y={leftY} width={leftW} height={leftH} rx="10" fill="#F8FAFC" stroke="#E2E8F0" />
      <text x={leftX + 14} y={leftY + 22} fontSize="11" fontWeight="bold" fill="#0F172A">
        DÉMARCHE EN 4 TEMPS
      </text>
      {guide.steps.slice(0, 4).map((step, index) => {
        const rowY = leftY + 34 + index * 66;
        const headingLines = wrapPracticeText(step.heading, 38, 2);
        return (
          <g key={`step-${index}`}>
            <circle cx={leftX + 24} cy={rowY + 12} r="10" fill={accent} />
            <text
              x={leftX + 24}
              y={rowY + 16}
              fontSize="10"
              fontWeight="bold"
              fill="#FFFFFF"
              textAnchor="middle"
            >
              {step.index}
            </text>
            {headingLines.map((line, lineIndex) => (
              <text
                key={`h-${lineIndex}`}
                x={leftX + 42}
                y={rowY + 8 + lineIndex * 13}
                fontSize="10.5"
                fontWeight="bold"
                fill="#1E293B"
              >
                {line}
              </text>
            ))}
            {textLines(
              step.takeaway,
              46,
              1,
              leftX + 42,
              rowY + 10 + headingLines.length * 13,
              11,
              '#64748B',
              'take',
              8.5
            )}
          </g>
        );
      })}

      {/* À maîtriser */}
      <rect x={rightX} y={leftY} width={rightW} height="160" rx="10" fill="#EFF6FF" stroke="#BFDBFE" />
      <text x={rightX + 14} y={leftY + 22} fontSize="11" fontWeight="bold" fill="#1E3A8A">
        À MAÎTRISER
      </text>
      {guide.notions.slice(0, 3).map((notion, index) => {
        const rowY = leftY + 44 + index * 36;
        return (
          <g key={`notion-${index}`}>
            <circle cx={rightX + 20} cy={rowY - 3} r="3.5" fill={accent} />
            {textLines(notion, 50, 2, rightX + 30, rowY, 12, '#1E293B', 'notion')}
          </g>
        );
      })}

      {/* Pièges à éviter */}
      <rect x={rightX} y={pitfallsY} width={rightW} height={pitfallsH} rx="10" fill="#FFF7ED" stroke="#FED7AA" />
      <text x={rightX + 14} y={pitfallsY + 22} fontSize="11" fontWeight="bold" fill="#9A3412">
        PIÈGES À ÉVITER
      </text>
      {guide.pitfalls.slice(0, 2).map((pitfall, index) => {
        const rowY = pitfallsY + 46 + index * 42;
        return (
          <g key={`pitfall-${index}`}>
            <text x={rightX + 14} y={rowY} fontSize="11" fontWeight="bold" fill="#EA580C">
              ✕
            </text>
            {textLines(pitfall, 44, 2, rightX + 28, rowY, 12, '#7C2D12', 'pitfall')}
          </g>
        );
      })}

      {/* Vérification avant le QCM */}
      <rect x={leftX} y={checkY} width={WIDTH - 32} height={checkH} rx="10" fill="#F0FDF4" stroke="#BBF7D0" />
      <text x={leftX + 14} y={checkY + 22} fontSize="11" fontWeight="bold" fill="#166534">
        AVANT DE PASSER AU QCM — JE VÉRIFIE
      </text>
      {guide.checks.slice(0, 3).map((check, index) => {
        const x = leftX + 16 + index * columnWidth;
        return (
          <g key={`check-${index}`}>
            <rect x={x} y={checkY + 38} width="11" height="11" rx="2" fill="#FFFFFF" stroke="#16A34A" />
            <polyline
              points={`${x + 2},${checkY + 44} ${x + 5},${checkY + 47} ${x + 9},${checkY + 41}`}
              fill="none"
              stroke="#16A34A"
              strokeWidth="1.6"
            />
            {textLines(check, 30, 3, x + 17, checkY + 48, 12, '#14532D', 'check', 8.8)}
          </g>
        );
      })}
    </svg>
  );
};

export const ChapterPracticeCard: React.FC<Props> = ({ chapterId, compact = false }) => {
  const { allFiches } = useApp();

  // v80.22 — chapitre, cours et fiche lus par identifiant (plus de balayage).
  const chapter = useMemo(() => chapterById(chapterId), [chapterId]);
  const course = useMemo(() => coursesOfChapter(chapterId)[0], [chapterId]);
  const fiche = useMemo(() => fichesOfChapter(chapterId)[0], [chapterId]);
  const guide = useMemo(
    () => buildChapterPracticeGuide(chapter, course, fiche),
    [chapter, course, fiche]
  );

  if (!guide) return null;
  const subject = SUBJECTS.find((s) => s.id === guide.subjectId);
  const accent = subject?.color ?? '#1D4ED8';

  return (
    <figure
      className={`rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 ${
        compact ? '' : 'shadow-sm'
      }`}
    >
      <PracticeSvg guide={guide} accent={accent} />
      <figcaption className="mt-2 text-center text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
        Illustration pratique générée à partir du chapitre : la démarche réelle de ses quatre
        sections, ses notions essentielles, ses pièges et sa liste de vérification.
      </figcaption>
    </figure>
  );
};
