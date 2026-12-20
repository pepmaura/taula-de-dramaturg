import type { LanguageCode, Play } from '../types/play';

export interface OrthoIssue {
  id: string;
  sceneId: string;
  sceneTitle: string;
  blockId: string;
  severity: 'warning' | 'info';
  rule: string;
  message: string;
  excerpt: string;
  fix?: {
    label: string;
    replacementText: string;
  };
}

export function lintPlayOrthotypography(play: Play, lang: LanguageCode = play.language): OrthoIssue[] {
  const issues: OrthoIssue[] = [];
  const registeredNames = new Set(play.characters.map((c) => c.name.trim().toUpperCase()));

  for (const act of play.acts) {
    for (const scene of act.scenes) {
      for (const block of scene.blocks) {
        const text = block.text;
        if (!text.trim()) continue;

        // 1. Double spaces
        if (/ {2,}/.test(text)) {
          issues.push({
            id: `${block.id}-double-space`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'warning',
            rule: 'Espais dobles',
            message: 'S’han detectat espais consecutius innecessaris.',
            excerpt: text.slice(0, 70),
            fix: {
              label: 'Eliminar espais dobles',
              replacementText: text.replace(/ {2,}/g, ' '),
            },
          });
        }

        // 2. Unclosed parentheses for inline stage directions
        const opens = (text.match(/\(/g) || []).length;
        const closes = (text.match(/\)/g) || []).length;
        if (opens !== closes) {
          issues.push({
            id: `${block.id}-parens`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'warning',
            rule: 'Acotació sense tancar',
            message: `Hi ha ${opens} parèntesis d’obertura i ${closes} de tancament.`,
            excerpt: text.slice(0, 70),
          });
        }

        // 3. Space before punctuation (.,;:!?)
        if (/ [.,;:!?]/.test(text)) {
          issues.push({
            id: `${block.id}-punct-space`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'warning',
            rule: 'Espai abans de puntuació',
            message: 'No ha d’haver-hi espai abans d’un signe de puntuació.',
            excerpt: text.slice(0, 70),
            fix: {
              label: 'Corregir espaiat',
              replacementText: text.replace(/ ([.,;:!?])/g, '$1'),
            },
          });
        }

        // 4. Three dots -> typographic ellipsis or clean spacing
        if (/\.\.\.\./.test(text)) {
          issues.push({
            id: `${block.id}-dots`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'warning',
            rule: 'Punts suspensius excessius',
            message: 'Els punts suspensius sempre són exactament tres (...).',
            excerpt: text.slice(0, 70),
            fix: {
              label: 'Reduir a tres punts',
              replacementText: text.replace(/\.{4,}/g, '...'),
            },
          });
        }

        // 5. Straight quotes -> typographic guillemets (Catalan / Spanish)
        if ((lang === 'ca' || lang === 'es') && /"[^"]+"/.test(text)) {
          issues.push({
            id: `${block.id}-quotes`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'info',
            rule: 'Cometes tipogràfiques',
            message: 'En edició teatral catalana/espanyola es recomanen cometes baixes («...»).',
            excerpt: text.slice(0, 70),
            fix: {
              label: 'Convertir a «...»',
              replacementText: text.replace(/"([^"]+)"/g, '«$1»'),
            },
          });
        }

        // 6. Catalan ela geminada written as l.l or l-l
        if (lang === 'ca' && /\b\w*l[.-]l\w*\b/i.test(text)) {
          issues.push({
            id: `${block.id}-ela-geminada`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'warning',
            rule: 'Ela geminada (l·l)',
            message: 'Utilitza el punt volat (·) en lloc de punt o guionet a la ela geminada.',
            excerpt: text.slice(0, 70),
            fix: {
              label: 'Substituir per l·l',
              replacementText: text.replace(/([lL])[.-]([lL])/g, '$1·$2'),
            },
          });
        }

        // 7. Spanish opening ¿ or ¡ missing
        if (lang === 'es' && text.includes('?') && !text.includes('¿')) {
          issues.push({
            id: `${block.id}-es-quest`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'warning',
            rule: 'Signe d’interrogació d’obertura (¿)',
            message: 'En castellà cal obrir les preguntes amb «¿».',
            excerpt: text.slice(0, 70),
          });
        }

        // 8. Dialogue without punctuation at the end
        if (
          (block.type === 'dialogue' || block.type === 'aside') &&
          text.trim().length > 3 &&
          !/[.!?…»")—]$/.test(text.trim())
        ) {
          issues.push({
            id: `${block.id}-end-punct`,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            severity: 'info',
            rule: 'Puntuació final de rèplica',
            message: 'Aquesta rèplica no acaba amb signe de puntuació final.',
            excerpt: text.slice(0, 70),
            fix: {
              label: 'Afegir punt final',
              replacementText: `${text.trim()}.`,
            },
          });
        }

        // 9. Unregistered character name on dialogue block
        if ((block.type === 'dialogue' || block.type === 'aside') && block.characterName) {
          const upper = block.characterName.trim().toUpperCase();
          if (upper && !registeredNames.has(upper)) {
            issues.push({
              id: `${block.id}-unreg-char`,
              sceneId: scene.id,
              sceneTitle: scene.title,
              blockId: block.id,
              severity: 'info',
              rule: 'Personatge no registrat',
              message: `«${block.characterName}» apareix al text però no té fitxa a Personatges.`,
              excerpt: `${block.characterName}: ${text.slice(0, 50)}`,
            });
          }
        }
      }
    }
  }

  return issues;
}
