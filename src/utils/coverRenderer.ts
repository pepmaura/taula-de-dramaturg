import { DEFAULT_COVER_CONFIG } from '../data/templates';
import type { CoverConfig, CoverStyle, Play } from '../types/play';

export const COVER_PRESETS: Array<{
  id: CoverStyle;
  name: string;
  subtitle: string;
}> = [
  { id: 'classic', name: 'Clàssica editorial', subtitle: 'Centrada amb filets tipogràfics' },
  { id: 'modern', name: 'Moderna asimètrica', subtitle: 'Alineada a l’esquerra amb banda lateral' },
  { id: 'framed', name: 'Emmarcada de llibre', subtitle: 'Doble marc tipogràfic elegant' },
  { id: 'theatrical', name: 'Cartell teatral', subtitle: 'Capçalera fosca i imatge opcional' },
  { id: 'minimal', name: 'Minimalista / Concurs', subtitle: 'Neta, normativa i apta per a pseudònim' },
];

export const COVER_ACCENT_COLORS = [
  { label: 'Negre clàssic', value: '#1c1924' },
  { label: 'Violeta teatral', value: '#4c358f' },
  { label: 'Bordeus teló', value: '#7f1d1d' },
  { label: 'Blau nit', value: '#1e3a5f' },
  { label: 'Verd bosc', value: '#1f4e3d' },
  { label: 'Ocre daurat', value: '#8c6211' },
];

export function resolveCoverConfig(play: Play): CoverConfig {
  return { ...DEFAULT_COVER_CONFIG, ...(play.dossier.cover || {}) };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getCoverPrintCss(play: Play): string {
  const cov = resolveCoverConfig(play);
  const accent = cov.accentColor || '#4c358f';
  return `
  .cover-page {
    min-height: 242mm;
    box-sizing: border-box;
    page-break-after: always;
    display: flex;
    flex-direction: column;
    position: relative;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .cover-classic {
    justify-content: center;
    align-items: center;
    text-align: center;
    padding: 18mm 10mm;
  }
  .cover-classic .rule { width: 72px; height: 2px; background: ${accent}; margin: 18px auto; }
  .cover-classic h1 { font-size: 26pt; margin: 0; letter-spacing: 0.05em; text-transform: uppercase; color: #16141c; }
  .cover-modern {
    justify-content: space-between;
    text-align: left;
    border-left: 7px solid ${accent};
    padding: 18mm 10mm 16mm 16mm;
  }
  .cover-modern h1 { font-size: 30pt; line-height: 1.12; margin: 0 0 12px; letter-spacing: -0.01em; text-transform: uppercase; color: ${accent}; }
  .cover-framed {
    justify-content: center;
    align-items: center;
    text-align: center;
    border: 2px solid ${accent};
    outline: 1px solid ${accent};
    outline-offset: -7px;
    padding: 22mm 16mm;
  }
  .cover-framed h1 { font-size: 25pt; margin: 10px 0; letter-spacing: 0.06em; text-transform: uppercase; }
  .cover-theatrical {
    justify-content: space-between;
    padding: 0;
    border: 1px solid #e2ddd2;
  }
  .cover-theatrical .banner {
    background: ${accent};
    color: #faf6ec;
    padding: 26mm 16mm 20mm;
    text-align: left;
  }
  .cover-theatrical .banner h1 { font-size: 28pt; margin: 0 0 10px; letter-spacing: 0.04em; text-transform: uppercase; color: #faf6ec; }
  .cover-theatrical .banner .subtitle { color: rgba(250, 246, 236, 0.85); font-style: italic; font-size: 13pt; margin: 0; }
  .cover-theatrical .lower { padding: 14mm 16mm; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
  .cover-minimal {
    justify-content: space-between;
    text-align: center;
    padding: 36mm 14mm 16mm;
  }
  .cover-minimal h1 { font-size: 22pt; margin: 0 0 12px; letter-spacing: 0.04em; text-transform: uppercase; }
  .cover-img { max-height: 78mm; max-width: 100%; object-fit: cover; border-radius: 4px; margin: 14px auto; display: block; }
  .cover-subtitle { font-size: 13pt; font-style: italic; color: #4e4959; margin-top: 8px; }
  .cover-author { font-size: 13pt; font-weight: bold; margin-top: 22px; color: #16141c; }
  .cover-epigraph { font-size: 10.5pt; font-style: italic; color: #555; max-width: 120mm; margin: 22px auto 0; line-height: 1.5; }
  .cover-footer { margin-top: auto; padding-top: 24px; font-size: 9.5pt; color: #5c5768; }
  `;
}

export function renderCoverPageHtml(play: Play): string {
  const cov = resolveCoverConfig(play);
  const d = play.dossier;

  const authorLine = cov.anonymousMode
    ? cov.pseudonym.trim()
      ? `Lema / Pseudònim: ${escapeHtml(cov.pseudonym.trim())}`
      : 'Obra presentada sota plica'
    : d.author
      ? escapeHtml(d.author)
      : '';

  const metaParts: string[] = [];
  if (cov.companyOrProduction.trim() && !cov.anonymousMode) metaParts.push(escapeHtml(cov.companyOrProduction.trim()));
  if (cov.showPhase && play.currentPhaseLabel) metaParts.push(escapeHtml(play.currentPhaseLabel));
  if (cov.showYear && d.year) metaParts.push(escapeHtml(d.year));
  if (cov.showContact && d.contactEmail && !cov.anonymousMode) metaParts.push(escapeHtml(d.contactEmail));
  const footerLine = metaParts.join(' · ');

  const imgHtml = cov.coverImageDataUrl
    ? `<img src="${cov.coverImageDataUrl}" alt="" class="cover-img" />`
    : '';
  const epigraphHtml = cov.epigraph.trim()
    ? `<div class="cover-epigraph">«${escapeHtml(cov.epigraph.trim()).replace(/\n/g, '<br/>')}»</div>`
    : '';

  if (cov.style === 'modern') {
    return `<section class="cover-page cover-modern">
      <div>
        ${cov.companyOrProduction.trim() && !cov.anonymousMode ? `<div style="font-size:9.5pt;letter-spacing:0.12em;text-transform:uppercase;color:#666;margin-bottom:16px;">${escapeHtml(cov.companyOrProduction.trim())}</div>` : ''}
        <h1>${escapeHtml(play.title)}</h1>
        ${d.subtitle ? `<div class="cover-subtitle">${escapeHtml(d.subtitle)}</div>` : ''}
        ${imgHtml}
        ${epigraphHtml ? `<div class="cover-epigraph" style="margin-left:0;">«${escapeHtml(cov.epigraph.trim()).replace(/\n/g, '<br/>')}»</div>` : ''}
      </div>
      <div>
        ${authorLine ? `<div class="cover-author">${authorLine}</div>` : ''}
        ${footerLine ? `<div class="cover-footer" style="padding-top:8px;">${footerLine}</div>` : ''}
      </div>
    </section>`;
  }

  if (cov.style === 'framed') {
    return `<section class="cover-page cover-framed">
      <h1>${escapeHtml(play.title)}</h1>
      ${d.subtitle ? `<div class="cover-subtitle">${escapeHtml(d.subtitle)}</div>` : ''}
      ${imgHtml}
      ${authorLine ? `<div class="cover-author">${authorLine}</div>` : ''}
      ${epigraphHtml}
      ${footerLine ? `<div class="cover-footer">${footerLine}</div>` : ''}
    </section>`;
  }

  if (cov.style === 'theatrical') {
    return `<section class="cover-page cover-theatrical">
      <div class="banner">
        ${cov.companyOrProduction.trim() && !cov.anonymousMode ? `<div style="font-size:9pt;letter-spacing:0.15em;text-transform:uppercase;opacity:0.8;margin-bottom:14px;">${escapeHtml(cov.companyOrProduction.trim())}</div>` : ''}
        <h1>${escapeHtml(play.title)}</h1>
        ${d.subtitle ? `<div class="subtitle">${escapeHtml(d.subtitle)}</div>` : ''}
      </div>
      <div class="lower">
        <div>
          ${imgHtml}
          ${epigraphHtml}
        </div>
        <div>
          ${authorLine ? `<div class="cover-author">${authorLine}</div>` : ''}
          ${footerLine ? `<div class="cover-footer" style="padding-top:6px;">${footerLine}</div>` : ''}
        </div>
      </div>
    </section>`;
  }

  if (cov.style === 'minimal') {
    return `<section class="cover-page cover-minimal">
      <div>
        <h1>${escapeHtml(play.title)}</h1>
        ${d.subtitle ? `<div class="cover-subtitle">${escapeHtml(d.subtitle)}</div>` : ''}
        ${authorLine ? `<div class="cover-author">${authorLine}</div>` : ''}
        ${epigraphHtml}
      </div>
      ${footerLine ? `<div class="cover-footer">${footerLine}</div>` : ''}
    </section>`;
  }

  // Default: 'classic'
  return `<section class="cover-page cover-classic">
    <div class="rule"></div>
    <h1>${escapeHtml(play.title)}</h1>
    ${d.subtitle ? `<div class="cover-subtitle">${escapeHtml(d.subtitle)}</div>` : ''}
    <div class="rule"></div>
    ${imgHtml}
    ${authorLine ? `<div class="cover-author">${authorLine}</div>` : ''}
    ${epigraphHtml}
    ${footerLine ? `<div class="cover-footer">${footerLine}</div>` : ''}
  </section>`;
}
