import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  ShadingType,
} from 'docx';
import type { Play, ScriptBlock, TypographyConfig } from '../types/play';
import { getCoverPrintCss, renderCoverPageHtml } from './coverRenderer';
import { CUE_META, extractProductionCues } from './productionCues';
import type { TargetTranslationLang } from './translation';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .toLowerCase() || 'obra'
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInlineStageDirectionsHtml(text: string): string {
  const clean = text.replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, '').trim();
  return escapeHtml(clean).replace(/(\([^)]+\)|\[[^\]]+\])/g, '<em class="inline-sd">$1</em>');
}

function primaryDocxFontName(fontFamily: string): string {
  const first = fontFamily.split(',')[0]?.replace(/["']/g, '').trim();
  return first || 'Georgia';
}

function blockInlineStyleCss(b: ScriptBlock): string {
  const parts: string[] = [];
  if (b.bold) parts.push('font-weight:bold');
  if (b.italic) parts.push('font-style:italic');
  if (b.underline) parts.push('text-decoration:underline');
  if (b.uppercase) parts.push('text-transform:uppercase');
  if (b.align) parts.push(`text-align:${b.align}`);
  return parts.length > 0 ? ` style="${parts.join(';')}"` : '';
}

function openPrintDocument(
  title: string,
  bodyHtml: string,
  typography: TypographyConfig,
  options?: {
    pageMargin?: string;
    fontSizePt?: number;
    lineHeight?: number;
    showPageNumbers?: boolean;
    extraCss?: string;
  }
): void {
  const win = window.open('', '_blank');
  if (!win) {
    alert('El navegador ha bloquejat la finestra d’impressió. Permet finestres emergents per generar el PDF.');
    return;
  }

  const fontFamily = typography.fontFamily || 'Georgia, "Times New Roman", serif';
  const fontSizePt = options?.fontSizePt ?? Math.round(typography.fontSize * 0.82 * 10) / 10;
  const lineHeight = options?.lineHeight ?? typography.lineHeight ?? 1.45;
  const pageMargin = options?.pageMargin || `${typography.pageMarginMm || 22}mm 20mm ${typography.pageMarginMm || 22}mm 24mm`;
  const bottomCenterRule =
    options?.showPageNumbers === false
      ? 'content: "";'
      : `content: counter(page); font-family: ${fontFamily}; font-size: 9pt; color: #666;`;

  win.document.write(`<!doctype html>
<html lang="ca">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: ${pageMargin};
    @top-left { content: ""; }
    @top-center { content: ""; }
    @top-right { content: ""; }
    @bottom-left { content: ""; }
    @bottom-right { content: ""; }
    @bottom-center { ${bottomCenterRule} }
  }
  @page :first {
    @bottom-center { content: ""; }
  }
  body {
    font-family: ${fontFamily};
    color: #16141c;
    font-size: ${fontSizePt}pt;
    line-height: ${lineHeight};
    margin: 0;
  }
  .title-page { min-height: 235mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; page-break-after: always; }
  .title-page h1 { font-size: 24pt; margin: 0 0 10px; letter-spacing: 0.04em; text-transform: uppercase; }
  .title-page .subtitle { font-size: 13pt; font-style: italic; color: #555; margin-bottom: 36px; }
  .title-page .author { font-size: 13pt; font-weight: bold; }
  .title-page .meta { margin-top: 60px; font-size: 10pt; color: #666; }
  .dramatis { page-break-after: always; }
  .dramatis h2 { text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid #ccc; padding-bottom: 6px; }
  .dramatis-item { margin: 10px 0; }
  .act-heading { font-size: ${Math.round((fontSizePt + 2.5) * 10) / 10}pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.06em; margin: 28px 0 12px; page-break-before: always; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  .act-heading:first-of-type { page-break-before: auto; }
  .scene-heading { font-size: ${Math.round((fontSizePt + 0.8) * 10) / 10}pt; font-weight: bold; text-transform: uppercase; margin: 18px 0 10px; }
  .stage-dir { font-style: italic; color: #333; margin: 10px 0 12px 18px; }
  .dialogue-euro { display: grid; grid-template-columns: max-content 1fr; gap: 6px; margin: 8px 0; break-inside: avoid; }
  .dialogue-euro .cue { font-weight: bold; text-transform: uppercase; letter-spacing: 0.03em; }
  .dialogue-anglo { margin: 10px 0; break-inside: avoid; }
  .dialogue-anglo .cue { font-weight: bold; text-transform: uppercase; text-align: center; margin-bottom: 2px; }
  .dialogue-anglo .body { margin: 0 36px; }
  .aside-badge { font-style: italic; font-size: 9.5pt; color: #555; }
  .inline-sd { font-style: italic; color: #3d384a; }
  .highlight-actor { background: #fff3a1 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; padding: 3px 6px; border-radius: 4px; }
  .bilingual-row { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; border-bottom: 1px solid #eee; padding: 6px 0; break-inside: avoid; }
  .bilingual-col { font-size: ${Math.max(9.5, Math.round((fontSizePt - 1) * 10) / 10)}pt; }
  ${options?.extraCss || ''}
</style>
</head>
<body>${bodyHtml}</body>
</html>`);
  win.document.close();
  setTimeout(() => {
    win.focus();
    win.print();
  }, 250);
}

export function exportPlayToPrintPDF(
  play: Play,
  options: {
    mode: 'standard' | 'cast-copy';
    highlightCharacterId?: string;
    includeTitlePage?: boolean;
    includeDramatis?: boolean;
  }
): void {
  const isCast = options.mode === 'cast-copy';
  const preset = play.typography.formatPreset;
  const sep = play.typography.characterSeparator || ':';

  let html = '';

  if (options.includeTitlePage !== false) {
    html += renderCoverPageHtml(play);
  }

  if (options.includeDramatis !== false && play.characters.length > 0) {
    html += `<section class="dramatis"><h2>Personatges</h2>`;
    for (const ch of play.characters) {
      html += `<div class="dramatis-item"><strong>${escapeHtml(ch.name)}</strong>${
        ch.roleSubtitle ? ` — ${escapeHtml(ch.roleSubtitle)}` : ''
      }${ch.description ? `<div>${escapeHtml(ch.description)}</div>` : ''}</div>`;
    }
    html += `</section>`;
  }

  for (const act of play.acts) {
    html += `<div class="act-heading">${escapeHtml(act.title)}</div>`;
    for (const scene of act.scenes) {
      html += `<div class="scene-heading">${escapeHtml(scene.title)}</div>`;
      for (const b of scene.blocks) {
        if (b.type === 'act-heading' || b.type === 'scene-heading') continue;
        if (b.type === 'stage-direction' || b.type === 'didascalia') {
          html += `<div class="stage-dir"${blockInlineStyleCss(b)}>${formatInlineStageDirectionsHtml(b.text)}</div>`;
        } else {
          const isHl = Boolean(options.highlightCharacterId && b.characterId === options.highlightCharacterId);
          const asideTag = b.type === 'aside' ? '<span class="aside-badge">(Apart) </span>' : '';
          if (preset === 'european') {
            html += `<div class="dialogue-euro ${isHl ? 'highlight-actor' : ''}">
              <div class="cue">${escapeHtml(b.characterName || 'PERSONATGE')}${escapeHtml(sep)}</div>
              <div class="body"${blockInlineStyleCss(b)}>${asideTag}${formatInlineStageDirectionsHtml(b.text)}</div>
            </div>`;
          } else {
            html += `<div class="dialogue-anglo ${isHl ? 'highlight-actor' : ''}">
              <div class="cue">${escapeHtml(b.characterName || 'PERSONATGE')}</div>
              <div class="body"${blockInlineStyleCss(b)}>${asideTag}${formatInlineStageDirectionsHtml(b.text)}</div>
            </div>`;
          }
        }
      }
    }
  }

  openPrintDocument(`${play.title}${isCast ? ' — Còpia de lectura' : ''}`, html, play.typography, {
    pageMargin: isCast ? '20mm 42mm 20mm 20mm' : undefined,
    fontSizePt: isCast ? Math.round((play.typography.fontSize * 0.82 + 1.5) * 10) / 10 : undefined,
    lineHeight: isCast ? Math.max(1.7, play.typography.lineHeight + 0.25) : undefined,
    showPageNumbers: true,
    extraCss: getCoverPrintCss(play),
  });
}

export function exportBilingualPDF(play: Play, targetLang: TargetTranslationLang): void {
  const langLabel = targetLang === 'es' ? 'Castellà' : 'Anglès';
  const transMap = play.translations[targetLang] || {};
  let html = `<div style="margin-bottom:18px;border-bottom:2px solid #222;padding-bottom:8px;">
    <h1 style="margin:0;font-size:18pt;">${escapeHtml(play.title)} — Edició bilingüe (Català / ${langLabel})</h1>
    <div style="color:#555;font-size:10pt;">${escapeHtml(play.dossier.author || '')} · ${escapeHtml(play.currentPhaseLabel)}</div>
  </div>`;

  for (const act of play.acts) {
    html += `<div class="act-heading">${escapeHtml(act.title)}</div>`;
    for (const scene of act.scenes) {
      html += `<div class="scene-heading">${escapeHtml(scene.title)}</div>`;
      for (const b of scene.blocks) {
        const prefix =
          b.type === 'dialogue' || b.type === 'aside'
            ? `<strong>${escapeHtml(b.characterName || '')}${escapeHtml(play.typography.characterSeparator || ':')} </strong>`
            : '';
        const translated = transMap[b.id] || '—';
        html += `<div class="bilingual-row">
          <div class="bilingual-col">${prefix}${formatInlineStageDirectionsHtml(b.text)}</div>
          <div class="bilingual-col">${prefix}${formatInlineStageDirectionsHtml(translated)}</div>
        </div>`;
      }
    }
  }
  openPrintDocument(`${play.title} (CA-${targetLang.toUpperCase()})`, html, play.typography);
}

export function exportDossierPDF(play: Play): void {
  const d = play.dossier;
  const html = `
    ${renderCoverPageHtml(play)}
    <h1 style="text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Fitxa dramatúrgica — ${escapeHtml(play.title)}</h1>
    <p style="font-style:italic;color:#555;margin-top:0;">${escapeHtml(d.subtitle || '')} — ${escapeHtml(d.author || '')} (${escapeHtml(d.year || '')})</p>
    <hr/>
    <h2>Sinopsi breu</h2><p>${escapeHtml(d.shortSynopsis || '—').replace(/\n/g, '<br/>')}</p>
    <h2>Sinopsi argumental</h2><p>${escapeHtml(d.plotSynopsis || '—').replace(/\n/g, '<br/>')}</p>
    <h2>Temes i tractament</h2><p>${escapeHtml(d.themesAndTreatment || '—').replace(/\n/g, '<br/>')}</p>
    <h2>Presentació de personatges</h2><p>${escapeHtml(d.characterPresentations || '—').replace(/\n/g, '<br/>')}</p>
    <ul>${play.characters
      .map((c) => `<li><strong>${escapeHtml(c.name)}</strong> (${escapeHtml(c.roleSubtitle)}): ${escapeHtml(c.description)}</li>`)
      .join('')}</ul>
    <h2>Escenari i disseny</h2><p>${escapeHtml(d.settingNotes || '—').replace(/\n/g, '<br/>')}</p>
    <h2>Proposta de posada en escena</h2><p>${escapeHtml(d.stagingProposal || '—').replace(/\n/g, '<br/>')}</p>
  `;
  openPrintDocument(`Fitxa — ${play.title}`, html, play.typography, {
    showPageNumbers: true,
    extraCss: getCoverPrintCss(play),
  });
}

export async function buildPlayDocxBlob(
  play: Play,
  options?: { highlightCharacterId?: string; castCopy?: boolean }
): Promise<Blob> {
  const font = primaryDocxFontName(play.typography.fontFamily);
  const bodySizeHalfPt = Math.round((play.typography.fontSize + (options?.castCopy ? 2 : 0)) * 1.65);

  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun({ text: play.title.toUpperCase(), font, bold: true, size: bodySizeHalfPt + 14 })],
    }),
  ];

  if (play.dossier.subtitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [new TextRun({ text: play.dossier.subtitle, font, italics: true, size: bodySizeHalfPt + 2 })],
      })
    );
  }

  if (play.dossier.author) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
        children: [new TextRun({ text: play.dossier.author, font, italics: true, size: bodySizeHalfPt + 2 })],
      })
    );
  }

  if (play.characters.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 300, after: 160 },
        children: [new TextRun({ text: 'PERSONATGES', font, bold: true, size: bodySizeHalfPt + 4 })],
      })
    );
    for (const ch of play.characters) {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({ text: ch.name, font, bold: true, size: bodySizeHalfPt }),
            ...(ch.roleSubtitle ? [new TextRun({ text: ` — ${ch.roleSubtitle}`, font, size: bodySizeHalfPt })] : []),
          ],
        })
      );
    }
  }

  for (const act of play.acts) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 },
        children: [new TextRun({ text: act.title.toUpperCase(), font, bold: true, size: bodySizeHalfPt + 6 })],
      })
    );
    for (const scene of act.scenes) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 240, after: 140 },
          children: [new TextRun({ text: scene.title.toUpperCase(), font, bold: true, size: bodySizeHalfPt + 2 })],
        })
      );
      for (const b of scene.blocks) {
        if (b.type === 'act-heading' || b.type === 'scene-heading') continue;
        const cleanText = b.text.replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, '').trim();
        if (b.type === 'stage-direction' || b.type === 'didascalia') {
          children.push(
            new Paragraph({
              indent: { left: 420 },
              spacing: { after: 140 },
              children: [new TextRun({ text: cleanText, font, size: bodySizeHalfPt, italics: true })],
            })
          );
        } else {
          const isHighlighted = Boolean(
            options?.highlightCharacterId && b.characterId === options.highlightCharacterId
          );
          const highlightProps = isHighlighted ? { highlight: 'yellow' as const } : {};
          const runs: TextRun[] = [
            new TextRun({
              text: `${(b.characterName || 'PERSONATGE').toUpperCase()}${play.typography.characterSeparator || ':'} `,
              font,
              size: bodySizeHalfPt,
              bold: true,
              ...highlightProps,
            }),
          ];
          if (b.type === 'aside') {
            runs.push(
              new TextRun({ text: '(Apart) ', font, size: bodySizeHalfPt, italics: true, ...highlightProps })
            );
          }
          // Split inline parenthetical/bracketed stage directions & didascàlies
          const parts = cleanText.split(/(\([^)]+\)|\[[^\]]+\])/g);
          for (const p of parts) {
            if (!p) continue;
            if ((p.startsWith('(') && p.endsWith(')')) || (p.startsWith('[') && p.endsWith(']'))) {
              runs.push(new TextRun({ text: p, font, size: bodySizeHalfPt, italics: true, ...highlightProps }));
            } else {
              runs.push(
                new TextRun({
                  text: p,
                  font,
                  size: bodySizeHalfPt,
                  bold: b.bold,
                  italics: b.italic,
                  ...highlightProps,
                })
              );
            }
          }
          children.push(
            new Paragraph({
              indent: { left: 720, hanging: 720 },
              spacing: { after: options?.castCopy ? 220 : 140 },
              children: runs,
            })
          );
        }
      }
    }
  }

  const doc = new Document({ sections: [{ properties: {}, children }] });
  return Packer.toBlob(doc);
}

export async function exportPlayToDocx(play: Play): Promise<void> {
  const blob = await buildPlayDocxBlob(play);
  triggerDownload(blob, `${safeSlug(play.title)}.docx`);
}

export async function buildDossierDocxBlob(play: Play): Promise<Blob> {
  const font = primaryDocxFontName(play.typography.fontFamily);
  const sz = Math.round(play.typography.fontSize * 1.65);
  const d = play.dossier;

  const section = (heading: string, content: string): Paragraph[] => [
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 100 },
      children: [new TextRun({ text: heading, font, bold: true, size: sz + 4 })],
    }),
    new Paragraph({
      spacing: { after: 160 },
      children: [new TextRun({ text: content || '—', font, size: sz })],
    }),
  ];

  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new TextRun({ text: `FITXA DRAMATÚRGICA — ${play.title.toUpperCase()}`, font, bold: true, size: sz + 10 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
      children: [
        new TextRun({
          text: [d.subtitle, d.author, d.year].filter(Boolean).join(' · '),
          font,
          italics: true,
          size: sz,
        }),
      ],
    }),
    ...section('Sinopsi breu', d.shortSynopsis),
    ...section('Sinopsi argumental', d.plotSynopsis),
    ...section('Temes i tractament', d.themesAndTreatment),
    ...section('Presentació de personatges', d.characterPresentations),
    ...play.characters.map(
      (c) =>
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({ text: `• ${c.name}`, font, bold: true, size: sz }),
            ...(c.roleSubtitle ? [new TextRun({ text: ` (${c.roleSubtitle})`, font, italics: true, size: sz })] : []),
            ...(c.description ? [new TextRun({ text: `: ${c.description}`, font, size: sz })] : []),
          ],
        })
    ),
    ...section('Escenari i espai escènic', d.settingNotes),
    ...section('Proposta de posada en escena', d.stagingProposal),
  ];

  const doc = new Document({ sections: [{ properties: {}, children }] });
  return Packer.toBlob(doc);
}

export async function buildBilingualDocxBlob(play: Play, targetLang: TargetTranslationLang): Promise<Blob> {
  const font = primaryDocxFontName(play.typography.fontFamily);
  const sz = Math.max(18, Math.round(play.typography.fontSize * 1.45));
  const langLabel = targetLang === 'es' ? 'Castellà' : 'Anglès';
  const transMap = play.translations[targetLang] || {};
  const sep = play.typography.characterSeparator || ':';

  const rows: TableRow[] = [
    new TableRow({
      children: [
        new TableCell({
          width: { size: 50, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.CLEAR, fill: 'EAE6F2' },
          children: [new Paragraph({ children: [new TextRun({ text: 'CATALÀ (ORIGINAL)', font, bold: true, size: sz })] })],
        }),
        new TableCell({
          width: { size: 50, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.CLEAR, fill: 'EAE6F2' },
          children: [new Paragraph({ children: [new TextRun({ text: langLabel.toUpperCase(), font, bold: true, size: sz })] })],
        }),
      ],
    }),
  ];

  for (const act of play.acts) {
    rows.push(
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 2,
            children: [
              new Paragraph({
                spacing: { before: 160, after: 80 },
                children: [new TextRun({ text: act.title.toUpperCase(), font, bold: true, size: sz + 4 })],
              }),
            ],
          }),
        ],
      })
    );
    for (const scene of act.scenes) {
      for (const b of scene.blocks) {
        const prefix = b.type === 'dialogue' || b.type === 'aside' ? `${(b.characterName || '').toUpperCase()}${sep} ` : '';
        const isSd = b.type === 'stage-direction' || b.type === 'didascalia';
        const leftText = b.text.replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, '').trim();
        const rightText = (transMap[b.id] || '—').replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, '').trim();
        rows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({
                    children: [
                      ...(prefix ? [new TextRun({ text: prefix, font, bold: true, size: sz })] : []),
                      new TextRun({ text: leftText, font, italics: isSd, size: sz }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({
                    children: [
                      ...(prefix ? [new TextRun({ text: prefix, font, bold: true, size: sz })] : []),
                      new TextRun({ text: rightText, font, italics: isSd, size: sz }),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `${play.title.toUpperCase()} — EDICIÓ BILINGÜE (CATALÀ / ${langLabel.toUpperCase()})`,
                font,
                bold: true,
                size: sz + 6,
              }),
            ],
          }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}

export async function buildCuesDocxBlob(play: Play): Promise<Blob> {
  const font = primaryDocxFontName(play.typography.fontFamily);
  const sz = Math.max(18, Math.round(play.typography.fontSize * 1.45));
  const cues = extractProductionCues(play);

  const rows: TableRow[] = [
    new TableRow({
      children: ['Departament', 'Escena', 'Personatge', 'Indicació / Cue'].map(
        (h) =>
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: 'EAE6F2' },
            children: [new Paragraph({ children: [new TextRun({ text: h, font, bold: true, size: sz })] })],
          })
      ),
    }),
    ...cues.map(
      (c) =>
        new TableRow({
          children: [
            CUE_META[c.tag].label,
            `${c.actTitle} · ${c.sceneTitle}`,
            c.characterName || '—',
            c.description,
          ].map(
            (val) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: val, font, size: sz })] })],
              })
          ),
        })
    ),
  ];

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `GUIÓ DE REGIDORIA — ${play.title.toUpperCase()}`,
                font,
                bold: true,
                size: sz + 6,
              }),
            ],
          }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}

export async function buildPlainNoteDocxBlob(
  play: Play,
  heading: string,
  bodyMarkdownText: string
): Promise<Blob> {
  const font = primaryDocxFontName(play.typography.fontFamily);
  const sz = Math.round(play.typography.fontSize * 1.6);
  const paragraphs = bodyMarkdownText.split(/\n{2,}/).map(
    (para) =>
      new Paragraph({
        spacing: { after: 160 },
        children: [new TextRun({ text: para.trim(), font, size: sz })],
      })
  );
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 240 },
            children: [new TextRun({ text: heading, font, bold: true, size: sz + 8 })],
          }),
          ...paragraphs,
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}

export async function buildResearchBundleDocxBlob(play: Play): Promise<Blob> {
  const font = primaryDocxFontName(play.typography.fontFamily);
  const sz = Math.round(play.typography.fontSize * 1.55);
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: `FONTS D’INVESTIGACIÓ I MANUSCRIT — ${play.title.toUpperCase()}`,
          font,
          bold: true,
          size: sz + 10,
        }),
      ],
    }),
  ];

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 240, after: 120 },
      children: [new TextRun({ text: '1. DOCUMENTACIÓ I INVESTIGACIÓ', font, bold: true, size: sz + 4 })],
    })
  );

  for (const r of play.research) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 180, after: 80 },
        children: [new TextRun({ text: r.title, font, bold: true, size: sz + 2 })],
      })
    );
    const bodyText =
      r.type === 'image' || r.type === 'pdf'
        ? `[Arxiu ${r.type.toUpperCase()} adjunt dins Taula de dramaturg${r.sourceUrl ? ` · ${r.sourceUrl}` : ''}]`
        : r.content;
    children.push(
      new Paragraph({
        spacing: { after: 140 },
        children: [new TextRun({ text: bodyText, font, size: sz })],
      })
    );
  }

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 300, after: 120 },
      children: [new TextRun({ text: '2. MANUSCRIT ACTUAL', font, bold: true, size: sz + 4 })],
    })
  );

  for (const act of play.acts) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 100 },
        children: [new TextRun({ text: act.title.toUpperCase(), font, bold: true, size: sz + 2 })],
      })
    );
    for (const sc of act.scenes) {
      children.push(
        new Paragraph({
          spacing: { before: 140, after: 80 },
          children: [new TextRun({ text: sc.title.toUpperCase(), font, bold: true, size: sz })],
        })
      );
      for (const b of sc.blocks) {
        if (b.type === 'act-heading' || b.type === 'scene-heading') continue;
        const line =
          b.type === 'dialogue' || b.type === 'aside'
            ? `${(b.characterName || 'PERSONATGE').toUpperCase()}: ${b.text}`
            : `(${b.text})`;
        children.push(
          new Paragraph({
            spacing: { after: 90 },
            children: [
              new TextRun({
                text: line,
                font,
                size: sz,
                italics: b.type === 'stage-direction' || b.type === 'didascalia',
              }),
            ],
          })
        );
      }
    }
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBlob(doc);
}

export function exportPlayToFountain(play: Play): void {
  const lines: string[] = [
    `Title: ${play.title}`,
    `Author: ${play.dossier.author || ''}`,
    `Draft date: ${play.currentPhaseLabel} (${new Date().toLocaleDateString('ca-ES')})`,
    '',
  ];

  for (const act of play.acts) {
    lines.push(`# ${act.title}`);
    lines.push('');
    for (const scene of act.scenes) {
      lines.push(`## ${scene.title}`);
      lines.push('');
      for (const b of scene.blocks) {
        if (b.type === 'act-heading' || b.type === 'scene-heading') continue;
        if (b.type === 'stage-direction' || b.type === 'didascalia') {
          lines.push(`_${b.text}_`);
          lines.push('');
        } else {
          lines.push((b.characterName || 'PERSONATGE').toUpperCase());
          if (b.type === 'aside') lines.push('(apart)');
          lines.push(b.text);
          lines.push('');
        }
      }
    }
  }

  triggerDownload(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), `${safeSlug(play.title)}.fountain`);
}

function formatSrtTime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},000`;
}

function wrapSubtitleLines(text: string, maxCharsPerLine = 42): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let line1 = '';
  let line2 = '';

  const flush = () => {
    if (line1 || line2) {
      chunks.push(line2 ? `${line1}\n${line2}` : line1);
      line1 = '';
      line2 = '';
    }
  };

  for (const w of words) {
    if (!line1) {
      line1 = w;
    } else if (line1.length + 1 + w.length <= maxCharsPerLine && !line2) {
      line1 += ` ${w}`;
    } else if (!line2) {
      line2 = w;
    } else if (line2.length + 1 + w.length <= maxCharsPerLine) {
      line2 += ` ${w}`;
    } else {
      flush();
      line1 = w;
    }
  }
  flush();
  return chunks;
}

export function exportPlayToSubtitlesSRT(play: Play, lang: 'ca' | TargetTranslationLang = 'ca'): void {
  const transMap = lang === 'ca' ? null : play.translations[lang] || {};
  const entries: string[] = [];
  let index = 1;
  let clock = 0;

  for (const act of play.acts) {
    for (const scene of act.scenes) {
      for (const b of scene.blocks) {
        if (b.type !== 'dialogue' && b.type !== 'aside') continue;
        const raw = (transMap ? transMap[b.id] || b.text : b.text)
          .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
          .replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, '')
          .trim();
        if (!raw) continue;
        const prefix = b.characterName ? `${b.characterName}: ` : '';
        const chunks = wrapSubtitleLines(prefix + raw, 42);
        for (const c of chunks) {
          const duration = Math.max(2, Math.min(6, Math.ceil(c.length / 15)));
          entries.push(`${index}\n${formatSrtTime(clock)} --> ${formatSrtTime(clock + duration)}\n${c}\n`);
          clock += duration;
          index += 1;
        }
      }
    }
  }

  triggerDownload(
    new Blob([entries.join('\n')], { type: 'text/plain;charset=utf-8' }),
    `${safeSlug(play.title)}_sobretitols_${lang}.srt`
  );
}

export function exportPlayAsTemplate(play: Play): void {
  const templatePayload = {
    kind: 'taula-de-dramaturg-template',
    version: 1,
    name: `Plantilla basada en ${play.title}`,
    typography: play.typography,
    structure: play.acts.map((a) => ({
      title: a.title,
      scenes: a.scenes.map((s) => ({ title: s.title, synopsis: s.synopsis })),
    })),
    exportedAt: new Date().toISOString(),
  };
  triggerDownload(
    new Blob([JSON.stringify(templatePayload, null, 2)], { type: 'application/json' }),
    `${safeSlug(play.title)}.plantilla.json`
  );
}

export function exportPlayBackupJSON(play: Play, drafts: unknown[]): void {
  const payload = {
    kind: 'taula-de-dramaturg-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    play,
    drafts,
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `${safeSlug(play.title)}_${new Date().toISOString().slice(0, 10)}.taula.json`
  );
}

export function exportActorPacketHTML(play: Play, characterId: string): void {
  const ch = play.characters.find((c) => c.id === characterId);
  if (!ch) return;
  const sep = play.typography.characterSeparator || ':';
  let body = `<h1>${escapeHtml(play.title)} — Còpia de lectura per a ${escapeHtml(ch.name)}</h1>
    <p style="color:#555">${escapeHtml(ch.roleSubtitle || '')} · ${escapeHtml(play.currentPhaseLabel)}</p><hr/>`;
  for (const act of play.acts) {
    body += `<h2>${escapeHtml(act.title)}</h2>`;
    for (const scene of act.scenes) {
      body += `<h3>${escapeHtml(scene.title)}</h3>`;
      scene.blocks.forEach((b: ScriptBlock) => {
        if (b.type === 'stage-direction' || b.type === 'didascalia') {
          body += `<p style="font-style:italic;color:#444;margin-left:16px;">${formatInlineStageDirectionsHtml(b.text)}</p>`;
        } else if (b.type === 'dialogue' || b.type === 'aside') {
          const mine = b.characterId === characterId;
          body += `<div style="margin:10px 0;padding:8px 12px;border-radius:6px;${
            mine ? 'background:#fff3a1;border-left:4px solid #b7791f;font-weight:500;' : 'opacity:0.85;'
          }"><strong>${escapeHtml(b.characterName || '')}${escapeHtml(sep)}</strong> ${formatInlineStageDirectionsHtml(b.text)}</div>`;
        }
      });
    }
  }
  const html = `<!doctype html><html lang="ca"><head><meta charset="utf-8"/><title>${escapeHtml(
    play.title
  )} - ${escapeHtml(ch.name)}</title><style>body{max-width:740px;margin:32px auto;padding:0 24px;font-family:${play.typography.fontFamily};font-size:${play.typography.fontSize}px;line-height:${Math.max(1.55, play.typography.lineHeight)};color:#1b1824;background:#faf6ec;}</style></head><body>${body}</body></html>`;
  triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeSlug(play.title)}_${safeSlug(ch.name)}.html`);
}
