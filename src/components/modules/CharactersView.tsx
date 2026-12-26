import { useMemo, useState } from 'react';
import { GitFork, Grid3X3, Play, Plus, RefreshCcw, Trash2, Users, Volume2 } from 'lucide-react';
import { CHARACTER_COLORS } from '../../data/templates';
import { fetchNeuralAudioUrl, getVoicesForLanguage, NEURAL_VOICES, resolveCharacterVoiceId } from '../../services/ttsService';
import { useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { CharacterRelationship } from '../../types/play';
import { computeCastingDoubling, computeCharacterStats, makeMonogram } from '../../utils/analytics';

export function CharactersView() {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const addCharacter = usePlayStore((s) => s.addCharacter);
  const updateCharacter = usePlayStore((s) => s.updateCharacter);
  const deleteCharacter = usePlayStore((s) => s.deleteCharacter);
  const globalRenameCharacter = usePlayStore((s) => s.globalRenameCharacter);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);
  const setActiveModule = usePlayStore((s) => s.setActiveModule);

  const [subTab, setSubTab] = useState<'cards' | 'matrix' | 'relations'>('cards');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [renameInDirections, setRenameInDirections] = useState(true);
  const [costumeBuffer, setCostumeBuffer] = useState(1);
  const [testingVoice, setTestingVoice] = useState(false);
  const showToast = usePlayStore((s) => s.showToast);

  // New relationship form
  const [relTarget, setRelTarget] = useState('');
  const [relLabel, setRelLabel] = useState('');
  const [relType, setRelType] = useState<CharacterRelationship['type']>('conflicte');

  const statsMap = useMemo(() => (play ? computeCharacterStats(play) : {}), [play]);
  const casting = useMemo(() => (play ? computeCastingDoubling(play, costumeBuffer) : null), [play, costumeBuffer]);

  if (!play) return null;

  const selectedChar = play.characters.find((c) => c.id === selectedId) || play.characters[0] || null;
  const selectedStats = selectedChar ? statsMap[selectedChar.id] : null;
  const allScenes = play.acts.flatMap((a) => a.scenes.map((sc) => ({ actTitle: a.title, scene: sc })));

  const handleAddChar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const ch = addCharacter(newName, newRole);
    setSelectedId(ch.id);
    setNewName('');
    setNewRole('');
  };

  const handleAddRelation = () => {
    if (!selectedChar || !relTarget || !relLabel.trim()) return;
    const nextRels: CharacterRelationship[] = [
      ...selectedChar.relationships,
      { id: crypto.randomUUID(), targetCharacterId: relTarget, label: relLabel.trim(), type: relType },
    ];
    updateCharacter(selectedChar.id, { relationships: nextRels });
    setRelLabel('');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] p-6">
      <div className="mx-auto max-w-6xl">
        {/* Header & Subtabs */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">{t.charactersTitle}</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {play.characters.length} personatges registrats · Mínim d’intèrprets recomanat:{' '}
              <strong className="text-[var(--accent)]">{casting?.minActors ?? 0}</strong> (amb marge de {costumeBuffer} escena per canvi de vestuari).
            </p>
          </div>
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSubTab('cards')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
                subTab === 'cards' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" /> Fitxes i Analítica
            </button>
            <button
              type="button"
              onClick={() => setSubTab('matrix')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
                subTab === 'matrix' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" /> Matriu i Doblatge
            </button>
            <button
              type="button"
              onClick={() => setSubTab('relations')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
                subTab === 'relations' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <GitFork className="h-3.5 w-3.5" /> Mapa de relacions
            </button>
          </div>
        </div>

        {/* Add Character Inline Form */}
        <form
          onSubmit={handleAddChar}
          className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nom del nou personatge (p. ex. DIRECTOR)"
            className="min-w-[200px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)] uppercase outline-none focus:border-[var(--accent)]"
          />
          <input
            type="text"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            placeholder="Rol o arquetip (p. ex. PROTAGONISTA. DIRECTOR D’ESCENA)"
            className="min-w-[240px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3.5 w-3.5" /> Afegir personatge
          </button>
        </form>

        {subTab === 'cards' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Appia-style Character Card Grid */}
            <div className="grid grid-cols-1 content-start gap-3 sm:grid-cols-2 lg:col-span-5">
              {play.characters.map((ch) => {
                const st = statsMap[ch.id];
                const isSel = selectedChar?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(ch.id);
                      setRenameDraft(ch.name);
                    }}
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      isSel
                        ? 'border-[var(--accent)] bg-[var(--bg-panel)] ring-1 ring-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold text-white shadow-sm"
                        style={{ backgroundColor: ch.color }}
                      >
                        {ch.monogram}
                      </div>
                      <span className="rounded-md bg-[var(--bg-app)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                        {ch.order}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-bold tracking-wide text-[var(--text-primary)] uppercase">
                      {ch.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-[11px] font-medium tracking-wide text-[var(--accent)] uppercase">
                      {ch.roleSubtitle || 'Sense rol definit'}
                    </p>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>Apareix en {st?.sceneIds.length ?? 0} escenes</span>
                      <span>{st?.lineCount ?? 0} rèpliques</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Character Detailed Sheet */}
            <div className="lg:col-span-7">
              {selectedChar && selectedStats ? (
                <div className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl text-base font-bold text-white"
                        style={{ backgroundColor: selectedChar.color }}
                      >
                        {selectedChar.monogram}
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-[var(--text-primary)]">{selectedChar.name}</h3>
                        <div className="mt-1 flex gap-1">
                          {CHARACTER_COLORS.map((col) => (
                            <button
                              key={col}
                              type="button"
                              onClick={() => updateCharacter(selectedChar.id, { color: col })}
                              className={`h-4 w-4 rounded-full ${selectedChar.color === col ? 'ring-2 ring-white' : ''}`}
                              style={{ backgroundColor: col }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCharacter(selectedChar.id)}
                      className="flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Eliminar
                    </button>
                  </div>

                  {/* Stats KPI strip */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-[var(--bg-app)] p-3">
                      <div className="text-[10px] text-[var(--text-muted)] uppercase">Rèpliques</div>
                      <div className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">{selectedStats.lineCount}</div>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-app)] p-3">
                      <div className="text-[10px] text-[var(--text-muted)] uppercase">Paraules</div>
                      <div className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">{selectedStats.wordCount}</div>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-app)] p-3">
                      <div className="text-[10px] text-[var(--text-muted)] uppercase">Pes al diàleg</div>
                      <div className="mt-0.5 text-lg font-bold text-[var(--accent)]">{selectedStats.percentageOfDialogue}%</div>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-app)] p-3">
                      <div className="text-[10px] text-[var(--text-muted)] uppercase">Mitjana/rèplica</div>
                      <div className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">{selectedStats.avgWordsPerLine} par.</div>
                    </div>
                  </div>

                  {/* Global Rename */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                    <div className="mb-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      Reanomenat global (actualitza totes les escenes)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={renameDraft || selectedChar.name}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1 text-xs uppercase text-[var(--text-primary)]"
                      />
                      <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={renameInDirections}
                          onChange={(e) => setRenameInDirections(e.target.checked)}
                        />
                        També dins acotacions
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (renameDraft.trim()) {
                            globalRenameCharacter(selectedChar.id, renameDraft, renameInDirections);
                          }
                        }}
                        className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                      >
                        <RefreshCcw className="h-3 w-3" /> Aplicar
                      </button>
                    </div>
                  </div>

                  {/* Character Sheet Fields */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Rol / Subtítol</label>
                      <input
                        type="text"
                        value={selectedChar.roleSubtitle}
                        onChange={(e) =>
                          updateCharacter(selectedChar.id, {
                            roleSubtitle: e.target.value,
                            monogram: makeMonogram(selectedChar.name),
                          })
                        }
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Descripció i psicologia</label>
                      <textarea
                        rows={2}
                        value={selectedChar.description}
                        onChange={(e) => updateCharacter(selectedChar.id, { description: e.target.value })}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Arc dramàtic</label>
                        <textarea
                          rows={2}
                          value={selectedChar.arc}
                          onChange={(e) => updateCharacter(selectedChar.id, { arc: e.target.value })}
                          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Conflictes i desig</label>
                        <textarea
                          rows={2}
                          value={selectedChar.conflicts}
                          onChange={(e) => updateCharacter(selectedChar.id, { conflicts: e.target.value })}
                          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                    </div>

                    {/* Catalan Neural Voice Selector for this character */}
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                        Veu en català per a la Taula italiana (Mode assaig)
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={resolveCharacterVoiceId(selectedChar, selectedChar.order - 1, 'ca')}
                          onChange={(e) =>
                            updateCharacter(selectedChar.id, {
                              voiceConfig: { ...selectedChar.voiceConfig, voiceURI: e.target.value },
                            })
                          }
                          className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                        >
                          <optgroup label="Veus femenines en català">
                            {getVoicesForLanguage('ca')
                              .filter((v) => v.gender === 'female')
                              .map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.label}
                                </option>
                              ))}
                          </optgroup>
                          <optgroup label="Veus masculines en català">
                            {getVoicesForLanguage('ca')
                              .filter((v) => v.gender === 'male')
                              .map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.label}
                                </option>
                              ))}
                          </optgroup>
                        </select>
                        <button
                          type="button"
                          disabled={testingVoice}
                          onClick={async () => {
                            const vid = resolveCharacterVoiceId(selectedChar, selectedChar.order - 1, 'ca');
                            const opt = NEURAL_VOICES.find((v) => v.id === vid) || NEURAL_VOICES[0];
                            setTestingVoice(true);
                            try {
                              const url = await fetchNeuralAudioUrl(opt.sampleText, opt.id, 0);
                              const audio = new Audio(url);
                              audio.onended = () => URL.revokeObjectURL(url);
                              await audio.play();
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Error provant la veu');
                            } finally {
                              setTestingVoice(false);
                            }
                          }}
                          className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          {testingVoice ? 'Carregant...' : 'Provar veu'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Repeated filler words (Voice tic analysis) */}
                  {selectedStats.topRepeatedWords.length > 0 && (
                    <div className="rounded-xl bg-[var(--bg-app)] p-3 text-xs">
                      <div className="mb-1.5 font-semibold text-[var(--text-secondary)]">
                        Paraules més repetides / tics lèxics d’aquest personatge
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedStats.topRepeatedWords.map((w) => (
                          <span
                            key={w.word}
                            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-0.5 text-[11px]"
                          >
                            {w.word} <strong className="text-[var(--accent)]">×{w.count}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Clickable Appearances Index */}
                  <div>
                    <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                      Índex d’aparicions ({selectedStats.appearances.length} intervencions)
                    </div>
                    <div className="max-h-40 space-y-1 overflow-y-auto">
                      {selectedStats.appearances.map((app) => (
                        <button
                          key={app.blockId}
                          type="button"
                          onClick={() => {
                            setActiveScene(app.sceneId, app.blockId);
                            setActiveModule('escriptura');
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-1.5 text-left text-xs hover:border-[var(--accent)]"
                        >
                          <span className="truncate text-[var(--text-primary)]">«{app.excerpt}»</span>
                          <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                            {app.actTitle} · {app.sceneTitle}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-sm text-[var(--text-muted)]">
                  Selecciona o crea un personatge per veure la seva fitxa i analítica.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Presence Matrix + Casting Doubling Calculator */}
        {subTab === 'matrix' && casting && (
          <div className="space-y-6">
            <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4">
              <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]">Matriu de presència per escena</h3>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-2 pr-4">Personatge</th>
                    {allScenes.map(({ scene }, idx) => (
                      <th key={scene.id} className="px-2 py-2 text-center" title={scene.title}>
                        E{idx + 1}
                      </th>
                    ))}
                    <th className="pl-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {play.characters.map((ch) => {
                    const st = statsMap[ch.id];
                    return (
                      <tr key={ch.id} className="border-b border-[var(--border-subtle)]/50">
                        <td className="py-2 pr-4 font-semibold text-[var(--text-primary)]">
                          <span
                            className="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: ch.color }}
                          />
                          {ch.name}
                        </td>
                        {allScenes.map(({ scene }) => {
                          const present = st?.sceneIds.includes(scene.id);
                          return (
                            <td key={scene.id} className="px-2 py-2 text-center">
                              {present ? (
                                <span
                                  className="inline-block h-4 w-4 rounded-md"
                                  style={{ backgroundColor: ch.color }}
                                  title={`${ch.name} apareix a ${scene.title}`}
                                />
                              ) : (
                                <span className="text-[var(--text-muted)] opacity-25">·</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="pl-3 py-2 text-right font-semibold text-[var(--text-secondary)]">
                          {st?.sceneIds.length ?? 0}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Casting Doubling Calculator */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Calculadora de doblatge de repartiment (Casting Matrix)
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Agrupa personatges que mai coincideixen a escena per calcular el repartiment mínim viable.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  Marge de canvi de vestuari:
                  <select
                    value={costumeBuffer}
                    onChange={(e) => setCostumeBuffer(Number(e.target.value))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[var(--text-primary)]"
                  >
                    <option value={0}>0 escenes (només no coincidir)</option>
                    <option value={1}>1 escena de marge (recomanat)</option>
                    <option value={2}>2 escenes de marge</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {casting.actorGroups.map((g) => (
                  <div key={g.actorIndex} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                    <div className="mb-2 text-xs font-bold text-[var(--accent)]">Intèrpret #{g.actorIndex}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {g.characters.map((c) => (
                        <span
                          key={c.id}
                          className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                          style={{ backgroundColor: c.color }}
                        >
                          {c.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Interactive SVG Relationship Map */}
        {subTab === 'relations' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 lg:col-span-8">
              <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]">Mapa visual de relacions dramàtiques</h3>
              {play.characters.length === 0 ? (
                <p className="py-12 text-center text-xs text-[var(--text-muted)]">Afegeix personatges per dibuixar el mapa.</p>
              ) : (
                <svg viewBox="0 0 640 380" className="h-[360px] w-full rounded-xl bg-[var(--bg-app)]">
                  {(() => {
                    const cx = 320;
                    const cy = 190;
                    const radius = 130;
                    const coords = new Map<string, { x: number; y: number }>();
                    play.characters.forEach((ch, idx) => {
                      const angle = (idx / Math.max(1, play.characters.length)) * Math.PI * 2 - Math.PI / 2;
                      coords.set(ch.id, {
                        x: cx + radius * Math.cos(angle),
                        y: cy + radius * Math.sin(angle),
                      });
                    });

                    const relColors: Record<CharacterRelationship['type'], string> = {
                      aliat: '#2f855a',
                      conflicte: '#e53e3e',
                      familia: '#3182ce',
                      amor: '#d53f8c',
                      poder: '#d69e2e',
                      altre: '#805ad5',
                    };

                    return (
                      <>
                        {play.characters.flatMap((ch) =>
                          ch.relationships.map((rel) => {
                            const p1 = coords.get(ch.id);
                            const p2 = coords.get(rel.targetCharacterId);
                            if (!p1 || !p2) return null;
                            const mx = (p1.x + p2.x) / 2;
                            const my = (p1.y + p2.y) / 2;
                            return (
                              <g key={rel.id}>
                                <line
                                  x1={p1.x}
                                  y1={p1.y}
                                  x2={p2.x}
                                  y2={p2.y}
                                  stroke={relColors[rel.type]}
                                  strokeWidth="2.5"
                                  strokeDasharray={rel.type === 'conflicte' ? '6 4' : undefined}
                                />
                                <rect x={mx - 58} y={my - 10} width={116} height={20} rx={6} fill="#1d182b" stroke={relColors[rel.type]} />
                                <text x={mx} y={my + 4} textAnchor="middle" fill="#f1eef9" fontSize="9.5">
                                  {rel.label.slice(0, 20)}
                                </text>
                              </g>
                            );
                          })
                        )}

                        {play.characters.map((ch) => {
                          const pos = coords.get(ch.id)!;
                          return (
                            <g key={ch.id} onClick={() => setSelectedId(ch.id)} className="cursor-pointer">
                              <circle cx={pos.x} cy={pos.y} r={28} fill={ch.color} stroke="#faf6ec" strokeWidth="2.5" />
                              <text x={pos.x} y={pos.y + 4} textAnchor="middle" fill="#ffffff" fontWeight="bold" fontSize="13">
                                {ch.monogram}
                              </text>
                              <text x={pos.x} y={pos.y + 44} textAnchor="middle" fill="#f1eef9" fontWeight="600" fontSize="11">
                                {ch.name}
                              </text>
                            </g>
                          );
                        })}
                      </>
                    );
                  })()}
                </svg>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 lg:col-span-4">
              <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]">Afegir relació</h3>
              {selectedChar ? (
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[var(--text-muted)]">Des de:</span>{' '}
                    <strong className="text-[var(--text-primary)]">{selectedChar.name}</strong>
                  </div>
                  <select
                    value={relTarget}
                    onChange={(e) => setRelTarget(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-[var(--text-primary)]"
                  >
                    <option value="">Selecciona personatge destí...</option>
                    {play.characters
                      .filter((c) => c.id !== selectedChar.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                  <select
                    value={relType}
                    onChange={(e) => setRelType(e.target.value as CharacterRelationship['type'])}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-[var(--text-primary)]"
                  >
                    <option value="conflicte">Conflicte / Oposició</option>
                    <option value="aliat">Aliat / Suport</option>
                    <option value="familia">Família</option>
                    <option value="amor">Amor / Desig</option>
                    <option value="poder">Relació de poder</option>
                    <option value="altre">Altre</option>
                  </select>
                  <input
                    type="text"
                    value={relLabel}
                    onChange={(e) => setRelLabel(e.target.value)}
                    placeholder="Descripció (p. ex. Rival directe)"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddRelation}
                    className="w-full rounded-lg bg-[var(--accent)] py-2 font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    Connectar personatges
                  </button>

                  {selectedChar.relationships.length > 0 && (
                    <div className="mt-4 space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                      <div className="font-semibold text-[var(--text-secondary)]">Relacions de {selectedChar.name}</div>
                      {selectedChar.relationships.map((r) => {
                        const target = play.characters.find((c) => c.id === r.targetCharacterId);
                        return (
                          <div key={r.id} className="flex items-center justify-between rounded bg-[var(--bg-app)] px-2 py-1">
                            <span>
                              → <strong>{target?.name}</strong>: {r.label}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCharacter(selectedChar.id, {
                                  relationships: selectedChar.relationships.filter((x) => x.id !== r.id),
                                })
                              }
                              className="text-[var(--text-muted)] hover:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">Selecciona un personatge al mapa.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
