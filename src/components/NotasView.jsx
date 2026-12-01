import { useState, useEffect, useRef, useMemo, useCallback, useId } from "react";
import styles from "./NotasView.module.css";
import {
  MAX_GRADE,
  PASS_GRADE,
  isEnglishLetterGrade,
  isGradePassed,
  isGradeFailed,
  isValidNumericGrade,
  sanitizeNumericGrade,
} from "../utils/gradeHelpers.js";
import { APPROVED_GREEN } from "../utils/statusColors.js";
import { projectDesiredAverage, calcGlobalPond, simulateFailMateria } from "../utils/careerProgress.js";
import { IconCheck, IconX, IconClose, IconWarning, IconChevronDown } from "./Icons";
import { buildColorMap } from "../utils/horarioHelpers.js";

const points = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

function GradeScore({ value, className, color }) {
  return (
    <span className={styles.score}>
      <strong className={className} style={{ color }}>{points.format(value)}</strong>{" "}
      <span className={styles.scoreMax}>de {MAX_GRADE} pts</span>
    </span>
  );
}

function calcPonderado(materias, notasMap, semestreById) {
  let sumPond = 0, sumCred = 0;
  materias.forEach((m) => {
    const n = notasMap[m.id];
    const sem = semestreById.get(m.id);
    if (isEnglishLetterGrade(m, sem)) return;
    if (isValidNumericGrade(n?.nota)) {
      sumPond += Number(n.nota) * m.creditos;
      sumCred += m.creditos;
    }
  });
  if (sumCred === 0) return null;
  return { valor: sumPond / sumCred, creditos: sumCred, sumPond };
}

function buildSemestreMap(malla) {
  const map = new Map();
  malla.forEach((sem) => {
    if (typeof sem.semestre !== "number") return;
    sem.materias.forEach((m) => map.set(m.id, sem.semestre));
  });
  return map;
}


function GradeInput({ id, value, onChange, placeholder = "0–500" }) {
  return (
    <input
      className={styles.gradeInput}
      id={id}
      type="number" min="0" max={MAX_GRADE} step="any"
      value={value ?? ""}
      onChange={(e) => onChange(sanitizeNumericGrade(e.target.value))}
      placeholder={placeholder}
    />
  );
}

function LetterGradeSelect({ id, value, onChange }) {
  return (
    <select
      className={styles.letterSelect}
      id={id}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || undefined)}
    >
      <option value="">—</option>
      <option value="A">A — Aprobado</option>
      <option value="I">I — Insuficiente</option>
    </select>
  );
}

function GradeBadge({ mat, semestre, nota }) {
  if (nota === undefined || nota === null || nota === "") return null;
  const passed = isGradePassed(mat, semestre, nota);
  const failed = isGradeFailed(mat, semestre, nota);
  if (!passed && !failed) return null;

  const label = isEnglishLetterGrade(mat, semestre)
    ? <>{passed ? <IconCheck size={11} /> : <IconX size={11} />} {passed ? "Aprobado" : "Insuficiente"}</>
    : <>{passed ? <IconCheck size={11} /> : <IconX size={11} />} {passed ? "Aprobó" : "Asignatura perdida"}</>;

  return (
    <span className={`${styles.gradeBadge} ${passed ? styles.gradeBadgePass : styles.gradeBadgeFail}`}>
      {label}
    </span>
  );
}

function MateriaRow({ mat, semestre, notaData, onChange, materiaColor }) {
  const fieldId = useId();
  const estado = mat.estado;
  const nota   = notaData?.nota;
  const letterGrade = isEnglishLetterGrade(mat, semestre);
  const failed = isGradeFailed(mat, semestre, nota);
  const intentos = notaData?.intentos || [];

  const updateField = (field, val) => onChange({ ...notaData, [field]: val });
  const updateIntento = (idx, field, val) => {
    const newIntentos = intentos.map((it, i) => i === idx ? { ...it, [field]: val } : it);
    onChange({ ...notaData, intentos: newIntentos });
  };
  const addIntento = () => onChange({ ...notaData, intentos: [...intentos, { nota: undefined, semestre: "" }] });
  const removeIntento = (idx) => onChange({ ...notaData, intentos: intentos.filter((_, i) => i !== idx) });

  const showGradeFields = estado === "cursando" || estado === "aprobada";

  return (
    <div className={styles.materiaRow}>
      <div className={styles.materiaBody}>
        <div className={styles.materiaTop}>
          <div>
            <span className={styles.materiaId} style={{ "--materia-color": materiaColor }}>{mat.id}</span>
            <span className={styles.materiaNombre}>{mat.nombre}</span>
            {estado === "cursando" && (
              <span className={styles.cursandoTag}>En curso</span>
            )}
          </div>
          <span className={styles.materiaCreditos}>{mat.creditos} cr</span>
        </div>

        {showGradeFields && (
          <div className={styles.aprobadaFields}>
            <div className={styles.fieldGroup}>
              <label htmlFor={`${fieldId}-grade`}>Nota definitiva</label>
              <div className={styles.gradeWrap}>
                {letterGrade ? (
                  <LetterGradeSelect id={`${fieldId}-grade`} value={notaData?.nota} onChange={(v) => updateField("nota", v)} />
                ) : (
                  <GradeInput id={`${fieldId}-grade`} value={notaData?.nota} onChange={(v) => updateField("nota", v)} />
                )}
                <GradeBadge mat={mat} semestre={semestre} nota={nota} />
              </div>
            </div>

            {failed && (
              <div className={styles.repeticionSection}>
                <div className={styles.repeticionHeader}>
                  <span className={styles.repeticionLabel}>Intentos adicionales</span>
                  <button type="button" className={styles.addBtn} onClick={addIntento}>+ Agregar intento</button>
                </div>
                {intentos.map((it, idx) => (
                  <div key={idx} className={styles.intentoRow}>
                    <span className={styles.intentoNum}>Intento {it.intento ?? idx + 2}</span>
                    <div className={styles.fieldGroup}>
                      <label htmlFor={`${fieldId}-sem-${idx}`}>Semestre cursado</label>
                      <input
                        id={`${fieldId}-sem-${idx}`}
                        className={styles.textInput}
                        value={it.semestre || ""}
                        onChange={(e) => updateIntento(idx, "semestre", e.target.value)}
                        placeholder="Ej: 2024-2"
                      />
                    </div>
                    <div className={styles.fieldGroup}>
                      <label htmlFor={`${fieldId}-attempt-${idx}`}>Nota</label>
                      <div className={styles.gradeWrap}>
                        {letterGrade ? (
                          <LetterGradeSelect
                            id={`${fieldId}-attempt-${idx}`}
                            value={it.nota}
                            onChange={(v) => updateIntento(idx, "nota", v)}
                          />
                        ) : (
                          <GradeInput
                            id={`${fieldId}-attempt-${idx}`}
                            value={it.nota}
                            onChange={(v) => updateIntento(idx, "nota", v)}
                          />
                        )}
                        <GradeBadge mat={mat} semestre={semestre} nota={it.nota} />
                      </div>
                    </div>
                     <button type="button" className={styles.removeBtn} aria-label="Eliminar intento" onClick={() => removeIntento(idx)}><IconClose size={11} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {estado === "cursando" && (
          <details className={styles.materiaDetails}>
            <summary>Profesor y grupo</summary>
            <div className={styles.cursandoFields}>
              <div className={styles.fieldGroup}>
                <label htmlFor={`${fieldId}-profesor`}>Profesor</label>
                <input id={`${fieldId}-profesor`} className={styles.textInput} value={notaData?.profesor || ""}
                  onChange={(e) => updateField("profesor", e.target.value)} />
              </div>
              <div className={styles.fieldGroup}>
                <label htmlFor={`${fieldId}-grupo`}>Grupo</label>
                <input id={`${fieldId}-grupo`} className={styles.textInput} value={notaData?.grupo || ""}
                  onChange={(e) => updateField("grupo", e.target.value)} />
              </div>
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

export default function NotasView({ malla, notas, onSave, user }) {
  const [localNotas, setLocalNotas] = useState(notas || {});
  const [savedMsg, setSavedMsg]     = useState(false);
  const [view, setView]             = useState("semestres");
  const [expandedSemesters, setExpandedSemesters] = useState(() => {
    const active = (malla || []).filter((sem) => sem.materias.some((mat) => mat.estado === "cursando" || mat.estado === "aprobada"));
    const current = active.find((sem) => sem.semestre === Number(user?.semester));
    return new Set(current ? [current.semestre] : active.slice(0, 1).map((sem) => sem.semestre));
  });
  const [showDesiredMode, setShowDesiredMode] = useState(false);
  const [desiredAvg, setDesiredAvg]           = useState("");
  const [showFailSim, setShowFailSim]         = useState(false);
  const [failSimId, setFailSimId]             = useState("");
  const [failGrade, setFailGrade]             = useState("200");
  const [retakeGrade, setRetakeGrade]         = useState("400");

  const colors = user.themeColors || {};
  const colorA = colors.aprobada || APPROVED_GREEN;
  const colorC = colors.cursando || "#c8a96e";

  const semestreById = useMemo(() => buildSemestreMap(malla), [malla]);

  const isLocalEdit = useRef(false);
  const saveTimerRef = useRef(null);

  const updateNota = useCallback((id, data) => {
    isLocalEdit.current = true;
    setLocalNotas((prev) => ({ ...prev, [id]: data }));
  }, []);

  useEffect(() => {
    if (!isLocalEdit.current) return;
    isLocalEdit.current = false;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onSave(localNotas);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 1800);
    }, 800);
    return () => window.clearTimeout(saveTimerRef.current);
  }, [localNotas, onSave]);

  const activeSemesters = useMemo(() => malla.filter((sem) =>
    typeof sem.semestre === "number"
    && sem.materias.some((m) => m.estado === "cursando" || m.estado === "aprobada")
  ), [malla]);

  const allMaterias = useMemo(() => malla.flatMap((s) => s.materias), [malla]);
  const globalPond  = useMemo(() => calcGlobalPond(malla, localNotas), [malla, localNotas]);

  const totalCreditos = useMemo(() => allMaterias.reduce((a, m) => a + m.creditos, 0), [allMaterias]);
  const creditosAprobados = useMemo(() => allMaterias.reduce((acc, m) => {
    const n = localNotas[m.id];
    if (!n) return acc;
    const sem = semestreById.get(m.id);
    const notaMain = n.nota;
    const intentos = n.intentos || [];
    const aprobadoMain = isGradePassed(m, sem, notaMain);
    const tieneIntentoAprobado = intentos.some((i) => isGradePassed(m, sem, i.nota));
    if (aprobadoMain || tieneIntentoAprobado) return acc + m.creditos;
    return acc;
  }, 0), [allMaterias, localNotas, semestreById]);
  const pctAprobados = totalCreditos > 0 ? Math.round((creditosAprobados / totalCreditos) * 100) : 0;

  const formatNotaResumen = (nota) => isValidNumericGrade(nota) ? points.format(nota) : nota;

  const toggleSemester = (semester) => setExpandedSemesters((previous) => {
    const next = new Set(previous);
    if (next.has(semester)) next.delete(semester);
    else next.add(semester);
    return next;
  });

  const projection = useMemo(() => (showDesiredMode && desiredAvg !== ""
    ? projectDesiredAverage(malla, localNotas, desiredAvg)
    : null), [showDesiredMode, desiredAvg, malla, localNotas]);

  const simulables = useMemo(() => allMaterias
    .filter((m) => {
      if (m.estado !== "cursando") return false;
      if (isEnglishLetterGrade(m, semestreById.get(m.id))) return false;
      return true;
    })
    .sort((a, b) => (semestreById.get(a.id) ?? 99) - (semestreById.get(b.id) ?? 99)),
    [allMaterias, semestreById]);

  const failSim = useMemo(() => (showFailSim && failSimId
    ? simulateFailMateria(malla, localNotas, failSimId, {
        failedGrade: failGrade !== "" ? Number(failGrade) : undefined,
        retakeGrade: retakeGrade !== "" ? Number(retakeGrade) : undefined,
      })
    : null), [showFailSim, failSimId, malla, localNotas, failGrade, retakeGrade]);

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>Notas Generales</h2>
          {user.career && <p className={styles.subtitle}>{user.career}</p>}
        </div>
        <div className={styles.headerActions}>
          <div className={styles.viewToggle} role="group" aria-label="Vista de notas">
            <button type="button" aria-pressed={view === "semestres"} className={`${styles.toggleBtn} ${view === "semestres" ? styles.toggleActive : ""}`} onClick={() => setView("semestres")}>
              Por semestre
            </button>
            <button type="button" aria-pressed={view === "resumen"} className={`${styles.toggleBtn} ${view === "resumen" ? styles.toggleActive : ""}`} onClick={() => setView("resumen")}>
              Resumen global
            </button>
          </div>
          <span className={styles.saveBtnDone} role="status">
            {savedMsg && <><IconCheck size={12} /> Cambios guardados</>}
          </span>
        </div>
      </header>

      <section className={styles.globalBanner} aria-label="Avance académico">
        <div>
          <h3 className={styles.globalLabel}>Promedio ponderado global</h3>
          {globalPond && <GradeScore className={styles.globalVal} color={colorA} value={globalPond.valor} />}
          <p className={styles.globalSub}>
            {globalPond ? `Incluye ${globalPond.creditos} ${globalPond.creditos === 1 ? "crédito" : "créditos"} con nota` : "Aparece al registrar tu primera nota numérica."}
          </p>
        </div>
        <div className={styles.creditStats}>
          <div className={styles.creditStat}>
            <p className={styles.creditStatLabel}>Créditos aprobados</p>
            <p className={styles.creditStatVal}>
              <strong style={{ color: colorA }}>{creditosAprobados}</strong>{" "}
              <span className={styles.creditStatSuffix}>de {totalCreditos}</span>
            </p>
            <p className={styles.creditStatSub}>{totalCreditos > 0 && creditosAprobados === totalCreditos ? "Completaste los créditos del plan" : `${pctAprobados}% del plan de estudios`}</p>
          </div>
        </div>
      </section>

      <div className={styles.desiredBar}>
        <label className={styles.desiredToggle}>
          <input
            type="checkbox"
            checked={showDesiredMode}
            onChange={(e) => setShowDesiredMode(e.target.checked)}
          />
          <span>Proyectar promedio meta</span>
        </label>
        {showDesiredMode && (
          <div className={styles.desiredInputWrap}>
            <label className={styles.desiredInputLabel} htmlFor="notas-meta">Promedio meta (pts)</label>
            <input
              className={styles.desiredInput}
              id="notas-meta" type="number"
              min="0"
              max={MAX_GRADE}
              step="0.1"
              value={desiredAvg}
              onChange={(e) => setDesiredAvg(e.target.value)}
              placeholder="Ej: 380"
            />
          </div>
        )}
      </div>

      {showDesiredMode && projection && (
        <div className={`${styles.projectionPanel} ${!projection.feasible ? styles.projectionWarn : ""}`}>
          <div className={styles.projectionHeader}>
            <h3 className={styles.projectionTitle}>Proyección hacia tu meta</h3>
            {projection.currentAvg !== null && (
              <span className={styles.projectionCurrent}>
                Promedio actual: <strong>{points.format(projection.currentAvg)}</strong>
              </span>
            )}
          </div>
          {projection.message && (
            <p className={styles.projectionMessage}>{projection.message}</p>
          )}
          {projection.feasible && projection.requiredUniform !== null && (
            <>
              <p className={styles.projectionSummary}>
                Necesitas un promedio de <strong>{points.format(projection.requiredUniform)}</strong> en los
                {" "}<strong>{projection.pendingCred}</strong> créditos que aún no tienen nota
                {projection.requiredUniform >= PASS_GRADE ? " (aprobatorio)" : " (por debajo del mínimo 300)"}.
              </p>
              {[...projection.pendingBySem.entries()]
                .sort(([a], [b]) => a - b)
                .map(([semNum, mats]) => (
                  <div key={semNum} className={styles.projectionSem}>
                    <p className={styles.projectionSemTitle}>Semestre {semNum}</p>
                    <div className={styles.projectionList}>
                      {mats.map((m) => (
                        <div key={m.id} className={styles.projectionRow}>
                          <span className={styles.projectionNombre}>{m.nombre}</span>
                          <span className={styles.projectionCred}>{m.creditos} cr</span>
                          <span className={styles.projectionNota}>
                            {points.format(projection.requiredUniform)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </>
          )}
        </div>
      )}

      <div className={styles.desiredBar}>
        <label className={styles.desiredToggle}>
          <input
            type="checkbox"
            checked={showFailSim}
            onChange={(e) => {
              setShowFailSim(e.target.checked);
              if (!e.target.checked) setFailSimId("");
            }}
          />
          <span>Simular una materia reprobada</span>
        </label>
        {showFailSim && (
          <div className={styles.failSimWrap}>
            <select
              className={styles.failSimSelect}
              aria-label="Materia para simular"
              value={failSimId}
              onChange={(e) => setFailSimId(e.target.value)}
            >
              <option value="">Elige una materia…</option>
              {simulables.map((m) => {
                const n = localNotas[m.id];
                const notaActual = n
                  ? isValidNumericGrade(n.nota)
                    ? n.nota
                    : (n.intentos || []).find((it) => isValidNumericGrade(it.nota))?.nota
                  : undefined;
                return (
                  <option key={m.id} value={m.id}>
                    {m.id} · {m.nombre} (actual: {notaActual ?? "—"})
                  </option>
                );
              })}
            </select>
            {failSimId && (
              <>
                <label className={styles.desiredInputLabel} htmlFor="notas-perdida">Nota de pérdida</label>
                <input id="notas-perdida"
                  className={styles.desiredInput}
                  type="number"
                  min="0"
                  max={MAX_GRADE}
                  value={failGrade}
                  onChange={(e) => setFailGrade(e.target.value)}
                  placeholder="200"
                />
                <label className={styles.desiredInputLabel} htmlFor="notas-habilitacion">Habilitación</label>
                <input id="notas-habilitacion"
                  className={styles.desiredInput}
                  type="number"
                  min="0"
                  max={MAX_GRADE}
                  value={retakeGrade}
                  onChange={(e) => setRetakeGrade(e.target.value)}
                  placeholder="400"
                />
              </>
            )}
          </div>
        )}
      </div>

      {failSim && (
        <div className={`${styles.projectionPanel} ${failSim.delta !== null && failSim.delta < 0 ? styles.projectionWarn : ""}`}>
          <div className={styles.projectionHeader}>
            <h3 className={styles.projectionTitle}>
              <IconWarning size={13} /> Simulación de repitencia
            </h3>
            <span className={styles.projectionCurrent}>
              {failSim.materia.id} · <strong>{failSim.materia.nombre}</strong>
            </span>
          </div>
          {failSim.hasNota ? (
            <>
              <div className={styles.failSimRow}>
                <div className={styles.failSimAvg}>
                  <span className={styles.failSimLabel}>Promedio actual</span>
                  <strong>{failSim.currentAvg !== null ? points.format(failSim.currentAvg) : "—"}</strong>
                </div>
                <span className={styles.failSimArrow} aria-hidden="true">→</span>
                <div className={styles.failSimAvg}>
                  <span className={styles.failSimLabel}>Si repruebas</span>
                  <strong>{failSim.newAvg !== null ? points.format(failSim.newAvg) : "—"}</strong>
                </div>
              </div>
              {failSim.delta !== null && (
                <p className={styles.failSimDelta}>
                  Cambio: <strong>{failSim.delta > 0 ? "+" : ""}{points.format(failSim.delta)}</strong> puntos
                  <span className={failSim.delta < 0 ? styles.failSimDeltaNeg : styles.failSimDeltaPos}>
                    {failSim.delta < 0 ? " · baja tu promedio" : failSim.delta > 0 ? " · sube tu promedio" : " · el promedio se mantiene"}
                  </span>
                </p>
              )}
            </>
          ) : (
            <p className={styles.projectionMessage}>Esta materia aún no tiene nota registrada.</p>
          )}
          <p className={styles.failSimHint}>
            En este modelo, la nota perdida ({failSim.simulatedFailedGrade}) y la habilitación ({failSim.simulatedRetakeGrade}) cuentan ambas en el ponderado global.
          </p>
        </div>
      )}

      {view === "semestres" && activeSemesters.map((sem) => {
        const activas = sem.materias.filter((m) => m.estado === "cursando" || m.estado === "aprobada");
        const pond = calcPonderado(activas, localNotas, semestreById);
        const materiaColors = buildColorMap(activas);

        return (
          <div key={sem.semestre} className={styles.semCard}>
            <button
              type="button"
              className={styles.semHeader}
              aria-expanded={expandedSemesters.has(sem.semestre)}
              aria-controls={`notas-semestre-${sem.semestre}`}
              onClick={() => toggleSemester(sem.semestre)}
            >
              <div className={styles.semTitle}>
                <span className={styles.semNum}>Semestre {sem.semestre}</span>
                <span className={styles.semCreditos}>{activas.reduce((a, m) => a + m.creditos, 0)} créditos</span>
              </div>
              {pond && (
                <div className={styles.semPond}>
                  <span className={styles.semPondLabel}>Ponderado semestral</span>
                  <GradeScore className={styles.semPondVal} color={colorA} value={pond.valor} />
                </div>
              )}
              <span className={`${styles.semChevron} ${expandedSemesters.has(sem.semestre) ? styles.semChevronOpen : ""}`} aria-hidden="true">
                <IconChevronDown size={17} />
              </span>
            </button>

            {expandedSemesters.has(sem.semestre) && (
              <div className={styles.semBody} id={`notas-semestre-${sem.semestre}`}>
                <div className={styles.materiasList}>
                  {activas.map((mat) => (
                    <MateriaRow
                      key={mat.id}
                      mat={mat}
                      semestre={sem.semestre}
                      notaData={localNotas[mat.id]}
                      onChange={(data) => updateNota(mat.id, data)}
                      materiaColor={materiaColors[mat.id]}
                    />
                  ))}
                </div>

                {pond && (
                  <div className={styles.semFooter}>
                    <span>El ponderado incluye <strong>{pond.creditos}</strong> {pond.creditos === 1 ? "crédito con nota" : "créditos con nota"}.</span>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {view === "resumen" && (
        <div className={styles.resumenWrap}>
          {activeSemesters.map((sem) => {
            const activas = sem.materias.filter((m) => m.estado === "cursando" || m.estado === "aprobada");
            const pond    = calcPonderado(activas, localNotas, semestreById);
            return (
              <div key={sem.semestre} className={styles.resumenRow}>
                <div className={styles.resumenLeft}>
                  <span className={styles.resumenSem}>Semestre {sem.semestre}</span>
                  <div className={styles.resumenMaterias}>
                    {activas.map((m) => {
                      const n    = localNotas[m.id];
                      const nota = n?.nota;
                      const passed = isGradePassed(m, sem.semestre, nota);
                      const failed = isGradeFailed(m, sem.semestre, nota);
                      const intentos = n?.intentos || [];
                      const lastApproved = intentos.filter((i) => isGradePassed(m, sem.semestre, i.nota)).slice(-1)[0];
                      return (
                        <div key={m.id} className={styles.resumenMateria}>
                          <span className={styles.resumenDot}
                            style={{ background: m.estado === "cursando" ? colorC : colorA }} />
                          <span className={styles.resumenNombre}>{m.nombre}</span>
                          <span className={styles.resumenCred}>{m.creditos}cr</span>
                          {nota != null && nota !== "" ? (
                            <span className={`${styles.resumenNota} ${passed ? styles.resumenPass : styles.resumenFail}`}>
                              {formatNotaResumen(nota)}
                              {failed && lastApproved && (
                                 <span className={styles.resumenRetake}> → {formatNotaResumen(lastApproved.nota)} <IconCheck size={10} /></span>
                              )}
                            </span>
                          ) : (
                            <span className={styles.resumenSinNota}>—</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className={styles.resumenRight}>
                  {pond ? (
                    <>
                      <span className={styles.resumenPondLabel}>Ponderado</span>
                      <GradeScore className={styles.resumenPondVal} color={colorA} value={pond.valor} />
                      <span className={styles.resumenPondCred}>{pond.creditos} cr</span>
                    </>
                  ) : (
                    <span className={styles.resumenSinNota}>Sin notas</span>
                  )}
                </div>
              </div>
            );
          })}

          {globalPond && (
            <div className={styles.resumenTotal}>
              <span>Promedio ponderado total</span>
              <GradeScore className={styles.resumenTotalVal} color={colorA} value={globalPond.valor} />
            </div>
          )}
        </div>
      )}

      {activeSemesters.length === 0 && (
        <div className={styles.emptyState}>
          <p>No tienes materias aprobadas o en curso todavía.</p>
          <p>Marca una materia como <strong>En curso</strong> o <strong>Aprobada</strong> en la Malla para verla aquí.</p>
        </div>
      )}
    </div>
  );
}
