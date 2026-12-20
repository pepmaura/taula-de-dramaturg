import { useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Archive, ArrowDown, ArrowUp, GripVertical, MessageSquarePlus, Trash2 } from 'lucide-react';
import type { BlockType, Character, ScriptBlock, TypographyConfig } from '../../types/play';
import { CUE_META } from '../../utils/productionCues';

interface ScriptBlockRowProps {
  block: ScriptBlock;
  blockIndex: number;
  totalBlocks: number;
  sceneId: string;
  typography: TypographyConfig;
  characters: Character[];
  noteCount: number;
  isHighlighted: boolean;
  isActive: boolean;
  typewriterMode: boolean;
  showTranslationCol: boolean;
  translationText: string;
  onTranslationChange: (text: string) => void;
  onFocusBlock: () => void;
  onUpdate: (patch: Partial<ScriptBlock>) => void;
  onAddAfter: (nextType: BlockType, char?: { id?: string; name?: string }) => void;
  onMoveStep: (direction: -1 | 1) => void;
  onDelete: () => void;
  onDiscard: () => void;
  onAddNoteForBlock: () => void;
  onAutoCreateCharacter: (name: string) => Character;
}

const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  'act-heading': 'Acte',
  'scene-heading': 'Escena',
  'stage-direction': 'Acotació',
  dialogue: 'Diàleg',
  aside: 'Apart',
  didascalia: 'Didascàlia',
};

const CUE_REGEX = /#(attrezzo|llum|so|vestuari|efectes)\b/gi;
const INLINE_DIDASCALIA_SPLIT = /(\([^)]+\)|\[[^\]]+\])/g;

function renderFormattedDialogueText(text: string) {
  const parts = text.split(INLINE_DIDASCALIA_SPLIT);
  return parts.map((part, idx) => {
    if (!part) return null;
    if ((part.startsWith('(') && part.endsWith(')')) || (part.startsWith('[') && part.endsWith(']'))) {
      return (
        <em key={idx} className="italic opacity-80">
          {part}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ScriptBlockRow({
  block,
  blockIndex,
  totalBlocks,
  typography,
  characters,
  noteCount,
  isHighlighted,
  isActive,
  typewriterMode,
  showTranslationCol,
  translationText,
  onTranslationChange,
  onFocusBlock,
  onUpdate,
  onAddAfter,
  onMoveStep,
  onDelete,
  onDiscard,
  onAddNoteForBlock,
  onAutoCreateCharacter,
}: ScriptBlockRowProps) {
  const {
    attributes: dragAttributes,
    listeners: dragListeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: block.id });

  const sortableStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  };

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [showCharDropdown, setShowCharDropdown] = useState(false);
  const [isEditingText, setIsEditingText] = useState(false);

  // Auto-resize textarea to match content height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [block.text, typography.fontSize, typography.lineHeight, showTranslationCol, isEditingText]);

  const isDialogue = block.type === 'dialogue' || block.type === 'aside';
  const isStageDir = block.type === 'stage-direction' || block.type === 'didascalia';
  const isHeading = block.type === 'act-heading' || block.type === 'scene-heading';

  const cueTags = Array.from(new Set([...block.text.matchAll(CUE_REGEX)].map((m) => m[1].toLowerCase()))) as Array<
    keyof typeof CUE_META
  >;

  const filteredChars = characters.filter((c) =>
    !block.characterName
      ? true
      : c.name.toLowerCase().includes(block.characterName.trim().toLowerCase())
  );

  const insertInlineDidascalia = () => {
    const el = textareaRef.current;
    if (el && isEditingText) {
      const start = el.selectionStart ?? block.text.length;
      const end = el.selectionEnd ?? block.text.length;
      const selected = block.text.slice(start, end);
      const inserted = selected ? `(${selected})` : '()';
      const nextText = block.text.slice(0, start) + inserted + block.text.slice(end);
      onUpdate({ text: nextText });
      setTimeout(() => {
        el.focus();
        const cursorPos = selected ? start + inserted.length : start + 1;
        el.setSelectionRange(cursorPos, cursorPos);
      }, 10);
    } else {
      const nextText = block.text ? `${block.text.trimEnd()} ()` : '()';
      onUpdate({ text: nextText });
      setIsEditingText(true);
      setTimeout(() => {
        const ta = textareaRef.current;
        if (ta) {
          ta.focus();
          const pos = nextText.length - 1;
          ta.setSelectionRange(pos, pos);
        }
      }, 20);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl/Cmd + Shift + D inserts inline didascàlia (...) inside dialogue
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd' && isDialogue) {
      e.preventDefault();
      insertInlineDidascalia();
      return;
    }

    // Ctrl/Cmd + 1..6 shortcuts to switch block type
    if (e.ctrlKey || e.metaKey) {
      const map: Record<string, BlockType> = {
        '1': 'act-heading',
        '2': 'scene-heading',
        '3': 'stage-direction',
        '4': 'dialogue',
        '5': 'aside',
        '6': 'didascalia',
      };
      if (map[e.key]) {
        e.preventDefault();
        onUpdate({ type: map[e.key] });
        return;
      }
    }

    // Enter without Shift adds the next logical theatrical block
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isHeading) {
        onAddAfter('stage-direction');
      } else if (isStageDir) {
        onAddAfter('dialogue');
      } else {
        // Alternate to a different character if available, otherwise empty dialogue
        const other = characters.find((c) => c.id !== block.characterId);
        onAddAfter('dialogue', other ? { id: other.id, name: other.name } : undefined);
      }
      return;
    }

    // Tab on empty line toggles between Dialogue and Stage Direction
    if (e.key === 'Tab' && !block.text.trim()) {
      e.preventDefault();
      onUpdate({ type: isDialogue ? 'stage-direction' : 'dialogue' });
      return;
    }

    // Backspace on empty block deletes it
    if (e.key === 'Backspace' && !block.text && !block.characterName) {
      e.preventDefault();
      onDelete();
    }
  };

  const commitCharacterName = (raw: string) => {
    const clean = raw.trim().toUpperCase();
    if (!clean) return;
    const found = characters.find((c) => c.name.toUpperCase() === clean);
    if (found) {
      onUpdate({ characterId: found.id, characterName: found.name });
    } else {
      const created = onAutoCreateCharacter(clean);
      onUpdate({ characterId: created.id, characterName: created.name });
    }
    setShowCharDropdown(false);
  };

  const textStyle: React.CSSProperties = {
    fontFamily: typography.fontFamily,
    fontSize:
      block.type === 'act-heading'
        ? `${typography.fontSize + 4}px`
        : block.type === 'scene-heading'
          ? `${typography.fontSize + 1}px`
          : `${typography.fontSize}px`,
    lineHeight: typography.lineHeight,
    textAlign: block.align || (isDialogue && typography.formatPreset === 'anglo' ? 'left' : 'left'),
    fontWeight: block.bold || isHeading ? 700 : 400,
    fontStyle: block.italic || isStageDir ? 'italic' : 'normal',
    textDecoration: block.underline ? 'underline' : 'none',
    textTransform: block.uppercase || isHeading ? 'uppercase' : 'none',
  };

  const dimClass = typewriterMode && !isActive ? 'typewriter-dimmed' : '';

  return (
    <div
      ref={setNodeRef}
      style={sortableStyle}
      data-block-id={block.id}
      onClick={onFocusBlock}
      className={`group relative rounded-lg py-1.5 pr-2 pl-7 transition-all ${dimClass} ${
        isOver
          ? 'border-t-2 border-[var(--accent)]'
          : isHighlighted
            ? 'ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]'
            : isActive
              ? 'bg-black/[0.03] dark:bg-white/[0.03]'
              : 'hover:bg-black/[0.02]'
      }`}
    >
      {/* Left drag handle to reorder blocks smoothly */}
      <button
        type="button"
        {...dragAttributes}
        {...dragListeners}
        title="Arrossega per moure aquest bloc"
        aria-label="Moure bloc"
        className="no-print absolute top-2 left-1 touch-none cursor-grab rounded p-0.5 opacity-0 transition-opacity hover:bg-black/10 group-hover:opacity-65 group-focus-within:opacity-65 active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>

      {/* Floating quick action bar on hover / focus */}
      <div className="no-print absolute -top-2.5 right-2 z-10 hidden items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] shadow-md group-hover:flex group-focus-within:flex">
        <button
          type="button"
          disabled={blockIndex === 0}
          onClick={(e) => {
            e.stopPropagation();
            onMoveStep(-1);
          }}
          title="Pujar bloc una posició"
          className="rounded p-0.5 hover:text-[var(--accent)] disabled:opacity-25"
        >
          <ArrowUp className="h-3 w-3" />
        </button>
        <button
          type="button"
          disabled={blockIndex >= totalBlocks - 1}
          onClick={(e) => {
            e.stopPropagation();
            onMoveStep(1);
          }}
          title="Baixar bloc una posició"
          className="rounded p-0.5 hover:text-[var(--accent)] disabled:opacity-25"
        >
          <ArrowDown className="h-3 w-3" />
        </button>
        <select
          value={block.type}
          onChange={(e) => onUpdate({ type: e.target.value as BlockType })}
          aria-label="Tipus de bloc"
          className="bg-transparent text-[10px] font-medium text-[var(--text-primary)] outline-none"
        >
          {Object.entries(BLOCK_TYPE_LABELS).map(([k, lbl]) => (
            <option key={k} value={k} className="bg-[var(--bg-panel)] text-[var(--text-primary)]">
              {lbl}
            </option>
          ))}
        </select>
        {isDialogue && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              insertInlineDidascalia();
            }}
            title="Inserir didascàlia en cursiva dins del diàleg (Ctrl+Shift+D)"
            className="rounded px-1.5 py-0.5 italic hover:bg-[var(--bg-panel-hover)] hover:text-[var(--accent)]"
          >
            (didasc.)
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddNoteForBlock();
          }}
          title="Afegir nota ancorada a aquesta línia"
          className="rounded p-0.5 hover:text-[var(--accent)]"
        >
          <MessageSquarePlus className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDiscard();
          }}
          title="Enviar a la calaixera de descarts"
          className="rounded p-0.5 hover:text-amber-400"
        >
          <Archive className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title="Eliminar bloc"
          className="rounded p-0.5 hover:text-rose-400"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>

      {/* Main grid: single column or parallel bilingual column */}
      <div className={showTranslationCol ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : ''}>
        {/* Original Catalan / Source block */}
        <div>
          {isDialogue ? (
            <div
              className={
                typography.formatPreset === 'european'
                  ? 'grid grid-cols-[max-content_1fr] items-baseline gap-2'
                  : 'flex flex-col items-center'
              }
            >
              {/* Character cue input with exact-width auto-sizing + autocomplete */}
              <div className={`relative ${typography.formatPreset === 'anglo' ? 'w-56 text-center' : ''}`}>
                <div className={`inline-flex items-baseline ${typography.formatPreset === 'anglo' ? 'w-full justify-center' : ''}`}>
                  <span className={`inline-grid items-baseline ${typography.formatPreset === 'anglo' ? 'w-full' : ''}`}>
                    <span
                      aria-hidden="true"
                      style={{ fontFamily: typography.fontFamily, fontSize: `${typography.fontSize}px` }}
                      className="invisible col-start-1 row-start-1 whitespace-pre font-bold tracking-wide uppercase"
                    >
                      {block.characterName || 'PERSONATGE'}
                    </span>
                    <input
                      type="text"
                      value={block.characterName || ''}
                      placeholder="PERSONATGE"
                      onFocus={() => {
                        onFocusBlock();
                        setShowCharDropdown(true);
                      }}
                      onBlur={() => setTimeout(() => setShowCharDropdown(false), 180)}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        const exact = characters.find((c) => c.name.toUpperCase() === val.trim());
                        onUpdate({ characterName: val, characterId: exact?.id });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Tab') {
                          e.preventDefault();
                          commitCharacterName(block.characterName || '');
                          setIsEditingText(true);
                          setTimeout(() => textareaRef.current?.focus(), 10);
                        }
                      }}
                      style={{ fontFamily: typography.fontFamily, fontSize: `${typography.fontSize}px` }}
                      className={`col-start-1 row-start-1 w-full min-w-[2ch] bg-transparent font-bold tracking-wide uppercase outline-none placeholder:opacity-40 ${
                        typography.formatPreset === 'anglo' ? 'text-center' : ''
                      }`}
                    />
                  </span>
                  {typography.formatPreset === 'european' && block.characterName && (
                    <span
                      style={{ fontFamily: typography.fontFamily, fontSize: `${typography.fontSize}px` }}
                      className="font-bold select-none"
                    >
                      {typography.characterSeparator || ':'}
                    </span>
                  )}
                </div>

                {showCharDropdown && (filteredChars.length > 0 || (block.characterName || '').trim().length > 0) && (
                  <div className="no-print absolute top-full left-0 z-30 mt-1 w-48 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] py-1 shadow-xl">
                    {filteredChars.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onUpdate({ characterId: ch.id, characterName: ch.name });
                          setShowCharDropdown(false);
                          textareaRef.current?.focus();
                        }}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
                      >
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white"
                          style={{ backgroundColor: ch.color }}
                        >
                          {ch.monogram}
                        </span>
                        <span className="truncate font-semibold">{ch.name}</span>
                      </button>
                    ))}
                    {block.characterName?.trim() &&
                      !characters.some((c) => c.name.toUpperCase() === block.characterName?.trim().toUpperCase()) && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            commitCharacterName(block.characterName || '');
                            textareaRef.current?.focus();
                          }}
                          className="w-full border-t border-[var(--border-subtle)] px-2.5 py-1.5 text-left text-xs font-medium text-[var(--accent)] hover:bg-[var(--bg-panel-hover)]"
                        >
                          + Registrar «{block.characterName.trim().toUpperCase()}»
                        </button>
                      )}
                  </div>
                )}
              </div>

              {/* Dialogue body — renders inline (didascàlies) in italic when not actively typing */}
              <div className={typography.formatPreset === 'anglo' ? 'mt-0.5 w-full max-w-md' : 'w-full'}>
                {block.type === 'aside' && (
                  <span className="mr-1.5 text-xs italic opacity-65">(Apart)</span>
                )}
                {!isEditingText && block.text.trim().length > 0 ? (
                  <div
                    role="textbox"
                    tabIndex={0}
                    onClick={() => {
                      onFocusBlock();
                      setIsEditingText(true);
                      setTimeout(() => textareaRef.current?.focus(), 10);
                    }}
                    onFocus={() => {
                      onFocusBlock();
                      setIsEditingText(true);
                      setTimeout(() => textareaRef.current?.focus(), 10);
                    }}
                    style={textStyle}
                    className="min-h-[1.45em] w-full cursor-text whitespace-pre-wrap break-words"
                  >
                    {renderFormattedDialogueText(block.text)}
                  </div>
                ) : (
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={block.text}
                    onFocus={() => {
                      onFocusBlock();
                      setIsEditingText(true);
                    }}
                    onBlur={() => setIsEditingText(false)}
                    onChange={(e) => onUpdate({ text: e.target.value })}
                    onKeyDown={handleKeyDown}
                    placeholder="Escriu la rèplica... Usa (didascàlia) o [acotació] per inserir-les en cursiva"
                    style={textStyle}
                    className="w-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-xs placeholder:italic placeholder:opacity-40"
                  />
                )}
              </div>
            </div>
          ) : (
            <div className={isStageDir ? 'pl-5 opacity-85' : isHeading ? 'pt-3 pb-1' : ''}>
              <textarea
                ref={textareaRef}
                rows={1}
                value={block.text}
                onFocus={onFocusBlock}
                onChange={(e) => onUpdate({ text: e.target.value })}
                onKeyDown={handleKeyDown}
                placeholder={
                  isHeading
                    ? 'TÍTOL DE L’ACTE O ESCENA'
                    : block.type === 'didascalia'
                      ? 'Didascàlia en cursiva (acció, moviment, silenci, to...)'
                      : 'Acotació escènica en cursiva (afegeix #attrezzo #llum #so #vestuari)...'
                }
                style={textStyle}
                className="w-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-xs placeholder:opacity-40"
              />
            </div>
          )}

          {/* Subtle metadata pills: inline note count + production cue hashtags */}
          {(noteCount > 0 || cueTags.length > 0) && (
            <div className="no-print mt-0.5 flex flex-wrap items-center gap-1.5 pl-1">
              {noteCount > 0 && (
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                  {noteCount} {noteCount === 1 ? 'nota' : 'notes'}
                </span>
              )}
              {cueTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: CUE_META[tag].color }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Optional Parallel Bilingual Translation Column */}
        {showTranslationCol && (
          <div className="border-l border-dashed border-[var(--paper-border)] pl-3">
            {isDialogue && block.characterName && (
              <div className="mb-0.5 text-[11px] font-bold tracking-wide uppercase opacity-65">
                {block.characterName}
                {typography.characterSeparator}
              </div>
            )}
            <textarea
              rows={2}
              value={translationText}
              onChange={(e) => onTranslationChange(e.target.value)}
              placeholder="Traducció d’aquest bloc..."
              style={{
                ...textStyle,
                fontSize: `${Math.max(12, typography.fontSize - 1)}px`,
              }}
              className="w-full resize-none bg-transparent outline-none placeholder:text-xs placeholder:italic placeholder:opacity-35"
            />
          </div>
        )}
      </div>
    </div>
  );
}
