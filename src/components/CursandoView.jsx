import { useState, useMemo, useEffect, useRef, useId } from "react";
import styles from "./CursandoView.module.css";
import { IconCheck, IconUser, IconPlus, IconClose, IconChevronDown, IconSemester, IconGrades, IconTrash } from "./Icons";
import NotasView from "./NotasView";
import { APPROVED_GREEN } from "../utils/statusColors.js";
import { buildColorMap } from "../utils/horarioHelpers.js";

const NOTA_MIN  = 0;
const NOTA_MAX  = 500;
const NOTA_PASS = 300;
const pointsFormat = new Intl.NumberFormat("es-CO");
const gradeScaleFormat = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PESOS_DEFAULT = [150, 150, 200];
function migrateCortes(cortes) {
  if (!cortes || cortes.length === 0) {
    return PESOS_DEFAULT.map((peso, i) => ({ nombre: `Corte ${i + 1}`, peso, items: [] }));
  }
  const legacyPct = cortes.reduce((s, c) => s + (parseFloat(c.peso) || 0), 0) === 100;
  return cortes.map((c, i) => {
    if (c.items) {
      return legacyPct ? { ...c, peso: PESOS_DEFAULT[i] ?? c.peso } : c;
    }
    const peso = legacyPct ? (PESOS_DEFAULT[i] ?? c.peso) : parseFloat(c.peso) || 100;
    return {
      nombre: c.nombre || `Corte ${i + 1}`,
      peso,
      items: c.nota !== "" && c.nota !== undefined
        ? [{ nombre: "Evaluación", nota: Math.round((Number(c.nota) / 500) * peso), notaMax: peso }]
        : [],
    };
  });
}

function calcCorteNota(items) {
  if (!items || items.length === 0) return null;
  let suma = 0, contados = 0;
  items.forEach(({ nota }) => {
    const n = parseFloat(nota);
    if (!isNaN(n)) { suma += n; contados++; }
  });
  return contados > 0 ? Number(suma.toFixed(1)) : null;
}

function calcNotaFinal(cortes) {
  if (!cortes || cortes.length === 0) return null;
  let sumaPts = 0, sumaPeso = 0, tieneNotas = false;
  cortes.forEach((c) => {
    const p = parseFloat(c.peso);
    if (!isNaN(p) && p > 0) sumaPeso += p;
    const pts = calcCorteNota(c.items);
    if (pts !== null) { sumaPts += pts; tieneNotas = true; }
  });
  if (sumaPeso === 0 || !tieneNotas) return null;
  return Number(((sumaPts / sumaPeso) * 500).toFixed(1));
}

function calcPuntosMateria(cortes) {
  let obtenidos = 0;
  let total = 0;
  let tieneNota = false;

  cortes.forEach(corte => {
    (corte.items || []).forEach(item => {
      const nota = parseFloat(item.nota);
      const notaMax = parseFloat(item.notaMax) || parseFloat(corte.peso);
      if (!Number.isNaN(nota)) {
        obtenidos += nota;
        tieneNota = true;
      }
      if (!Number.isNaN(notaMax) && notaMax > 0) total += notaMax;
    });
  });

  return tieneNota || total > 0 ? { obtenidos, total } : null;
}

function colorNota(nota) {
  if (nota === null || nota === undefined || nota === "") return "var(--text-muted)";
  return Number(nota) >= NOTA_PASS ? APPROVED_GREEN : "#e07070";
}

function calcPonderado(materias, cursandoData) {
  let sumPond = 0, sumCred = 0;
  materias.forEach((m) => {
    const d = cursandoData[m.id];
    if (!d) return;
    const nf = calcNotaFinal(d.cortes || migrateCortes([]));
    if (nf !== null) { sumPond += Number(nf) * m.creditos; sumCred += m.creditos; }
  });
  return sumCred > 0 ? { valor: (sumPond / sumCred).toFixed(1), creditos: sumCred } : null;
}

function CorteItemRow({ item, onChange, onRemove, max }) {
  const fieldId = useId();
  return (
    <div className={styles.itemRow}>
      <div className={styles.itemIdentity}>
        <input
          type="text"
          aria-label="Nombre de la evaluación"
          className={styles.itemNameInput}
          value={item.nombre}
          placeholder="Nombre de la evaluación"
          onChange={e => onChange({ ...item, nombre: e.target.value })}
        />
      </div>
      <div className={styles.inputGroup}>
        <label htmlFor={`${fieldId}-max`}>Puntos posibles</label>
        <input
          id={`${fieldId}-max`}
          type="number" min={1} max={500} step="0.1"
          className={styles.pesoInput}
          value={item.notaMax ?? ""}
          placeholder="—"
          onChange={e => onChange({ ...item, notaMax: e.target.value })}
        />
      </div>
      <div className={styles.inputGroup}>
        <label htmlFor={`${fieldId}-earned`}>Puntos obtenidos</label>
        <input
          id={`${fieldId}-earned`}
          type="number" min={NOTA_MIN} max={item.notaMax || max} step="0.1"
          className={styles.notaInput}
          value={item.nota}
          placeholder="—"
          onChange={e => onChange({ ...item, nota: e.target.value })}
        />
      </div>
      <button type="button" className={styles.removeBtn} onClick={onRemove} aria-label="Eliminar evaluación" title="Eliminar evaluación"><IconTrash size={15} /></button>
    </div>
  );
}

function CorteRow({ corte, idx, onChange, onRemove, canRemove }) {
  const corteNota = calcCorteNota(corte.items);
  const cortePeso = parseFloat(corte.peso) || 0;
  const cortePct = corteNota !== null && cortePeso > 0 ? (corteNota / cortePeso) * 500 : null;

  const updateItem = (i, val) => {
    const items = [...(corte.items || [])];
    items[i] = val;
    onChange({ ...corte, items });
  };
  const addItem = () => {
    onChange({ ...corte, items: [...(corte.items || []), { nombre: "", nota: "", notaMax: "" }] });
  };
  const removeItem = (i) => {
    onChange({ ...corte, items: (corte.items || []).filter((_, idx) => idx !== i) });
  };

  const metaOk = corteNota !== null && cortePeso > 0 && corteNota >= cortePeso;

  return (
    <div className={styles.corteSection}>
      <div className={styles.corteHeader}>
        <div className={styles.corteHeaderLeft}>
          <span className={styles.corteDetailTitle}>Evaluaciones del corte {idx + 1}</span>
        </div>
        <div className={styles.corteHeaderRight}>
          <div className={styles.inputGroup}>
            <label>Puntos del corte</label>
            <input
              aria-label="Puntos del corte" type="number" min={1} max={500}
              className={styles.pesoInput}
              value={corte.peso}
              onChange={e => onChange({ ...corte, peso: e.target.value })}
            />
          </div>
          {canRemove && (
            <button className={styles.removeBtn} onClick={onRemove} aria-label="Eliminar corte" title="Eliminar corte"><IconClose size={11} /></button>
          )}
        </div>
      </div>

        <div className={styles.corteContent}>
          <div className={styles.itemsPanel}>
            {(corte.items || []).length > 0 && (
              <div className={styles.itemsHead} aria-hidden="true">
                <span>Evaluación</span><span>Puntos posibles</span><span>Puntos obtenidos</span><span />
              </div>
            )}
            {(corte.items || []).length === 0 && (
              <p className={styles.itemsEmpty}>Empieza con la primera evaluación de este corte.</p>
            )}
            {(corte.items || []).map((item, i) => (
              <CorteItemRow
                key={i} item={item}
                max={cortePeso || 500}
                onChange={val => updateItem(i, val)}
                onRemove={() => removeItem(i)}
              />
            ))}
            <button type="button" className={styles.addItemBtn} onClick={addItem}><IconPlus size={14} /> Agregar evaluación</button>
          </div>

          {corteNota !== null && (
            <div className={styles.corteTotal} style={{ "--corte-color": colorNota(cortePct) }}>
              <div className={styles.corteTotalInfo}>
                <span className={styles.corteTotalLabel}>Puntos obtenidos</span>
                <span className={styles.corteTotalVal} style={{ color: colorNota(cortePct) }}>
                  {pointsFormat.format(corteNota)}
                  <span className={styles.corteTotalMax}>{cortePeso > 0 ? ` de ${pointsFormat.format(cortePeso)} pts` : " pts"}</span>
                </span>
              </div>
              <span className={`${styles.corteTotalStatus} ${metaOk ? styles.corteStatusOk : styles.corteStatusLow}`}>
                {metaOk ? "Meta alcanzada" : "Meta no alcanzada"}
              </span>
            </div>
          )}
        </div>
    </div>
  );
}

function MateriaCard({ materia, data, onChange, borderRadius, horarioClase, materiaColor }) {
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const [activeCorte, setActiveCorte] = useState(0);
  const rawData = data || {
    profesor: "", grupo: "", salon: "",
    cortes: [],
    repeticiones: [],
  };
  const d = {
    ...rawData,
    cortes: migrateCortes(rawData.cortes),
  };

  const notaFinal = calcNotaFinal(d.cortes);
  const paso   = notaFinal !== null && Number(notaFinal) >= NOTA_PASS;
  const cortesConNota = d.cortes.filter(corte => calcCorteNota(corte.items) !== null).length;
  const todosConNota = cortesConNota === d.cortes.length;

  const updateCorte = (i, val) => {
    const c = [...d.cortes];
    c[i] = val;
    onChange({ ...d, cortes: c });
  };
  const addCorte = () => {
    if (d.cortes.length >= 3) return;
    setActiveCorte(d.cortes.length);
    onChange({ ...d, cortes: [...d.cortes, { nombre: `Corte ${d.cortes.length + 1}`, peso: PESOS_DEFAULT[d.cortes.length] ?? 100, items: [] }] });
  };
  const removeCorte = (i) => {
    onChange({ ...d, cortes: d.cortes.filter((_, idx) => idx !== i) });
  };

  const autoProf = horarioClase?.profesor || "";
  const autoGrupo = horarioClase?.grupo || "";
  const autoSalon = horarioClase?.salonLabel || "";

  return (
    <div
      className={styles.card}
      style={{ borderRadius: `${borderRadius ?? 12}px` }}
    >
      <button type="button" className={styles.cardHeader} onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-controls={detailId}>
        <div className={styles.cardMeta}>
          <div className={styles.cardTop}>
            <span className={styles.cardId} style={{ "--materia-color": materiaColor }}>{materia.id}</span>
            <span className={styles.cardCreditos}>{materia.creditos} cr</span>
          </div>
          <p className={styles.cardNombre}>{materia.nombre}</p>
          {(d.profesor || d.grupo || autoProf) && (
            <p className={styles.cardSub}>
              {d.profesor || autoProf ? <span><IconUser size={11} /> {d.profesor || autoProf}</span> : null}
              {(d.grupo || autoGrupo) ? <span>· Grupo {d.grupo || autoGrupo}</span> : null}
            </p>
          )}
          {cortesConNota > 0 && (
            <span className={styles.cardProgress}>
              {todosConNota ? <IconCheck size={13} /> : <IconGrades size={13} />}
              {todosConNota ? "Hay notas en todos los cortes" : `${cortesConNota} de ${d.cortes.length} cortes con notas`}
            </span>
          )}
        </div>
        <div className={styles.cardRight}>
          {notaFinal !== null ? (
            <div className={styles.notaDisplay}>
              <span className={styles.notaScore}>
                <strong className={styles.notaNum}>{pointsFormat.format(notaFinal)}</strong>{" "}
                <span className={styles.notaMax}>de {NOTA_MAX} pts</span>
              </span>
              <span className={styles.notaStatus}>{paso ? "Aprueba" : "Pierde"}</span>
            </div>
          ) : (
            <span className={styles.notaEmpty}>Sin notas aún</span>
          )}
          <span className={styles.expandIcon} aria-hidden="true"><IconChevronDown size={14} /></span>
        </div>
      </button>

      <div id={detailId} hidden={!expanded}>
        {expanded && (
          <section className={styles.materiaDetail} aria-label={`Detalle de ${materia.nombre}`}>
          <div className={styles.cortesSection}>
            <div className={styles.sectionHeader}>
              <h4 className={styles.materiaSectionTitle}>Cortes</h4>
              {d.cortes.length < 3 && (
                 <button className={styles.addBtn} onClick={addCorte}><IconPlus size={11} /> Corte</button>
              )}
            </div>
            <div className={styles.corteTabs} role="group" aria-label={`Cortes de ${materia.nombre}`}>
              {d.cortes.map((c, i) => {
                const corteNota = calcCorteNota(c.items);
                const selectedCorte = Math.min(activeCorte, d.cortes.length - 1) === i;
                return (
                  <button
                    key={i}
                    type="button"
                    className={`${styles.corteTab} ${selectedCorte ? styles.corteTabActive : ""}`}
                    aria-pressed={selectedCorte}
                    onClick={() => setActiveCorte(i)}
                  >
                    <span className={styles.corteTabName}>{c.nombre || `Corte ${i + 1}`}</span>
                      <span className={styles.corteTabMeta}>{corteNota === null ? `${pointsFormat.format(c.peso)} pts posibles` : `${pointsFormat.format(corteNota)} de ${pointsFormat.format(c.peso)} pts`}</span>
                  </button>
                );
              })}
            </div>
            {d.cortes.map((c, i) => i === Math.min(activeCorte, d.cortes.length - 1) && (
              <CorteRow
                key={i} idx={i} corte={c}
                onChange={val => updateCorte(i, val)}
                onRemove={() => removeCorte(i)}
                canRemove={d.cortes.length > 1}
              />
            ))}
            {(() => {
              const sp = d.cortes.reduce((s, c) => s + (parseFloat(c.peso) || 0), 0);
              return sp > 0 && sp !== 500 ? (
                <p className={styles.pesoHint} style={{ color: sp > 500 ? "#e07070" : "var(--text-muted)" }}>
                  Los cortes suman {sp} puntos (debería ser 500)
                </p>
              ) : null;
            })()}
          </div>
          <details className={styles.materiaDetails}>
            <summary>Profesor, grupo y salón</summary>
            <div className={styles.infoRow}>
              <div className={styles.inputGroup}>
                <label>Profesor</label>
                <input type="text" className={styles.textInput}
                  aria-label="Profesor" value={d.profesor} placeholder={autoProf || "Nombre del profesor"}
                  onChange={e => onChange({ ...d, profesor: e.target.value })} />
              </div>
              <div className={styles.inputGroup}>
                <label>Grupo</label>
                <input type="text" className={styles.textInput}
                  aria-label="Grupo" value={d.grupo} placeholder={autoGrupo || "01, A, ..."}
                  onChange={e => onChange({ ...d, grupo: e.target.value })} />
              </div>
              <div className={styles.inputGroup}>
                <label>Salón</label>
                <input type="text" className={styles.textInput}
                  aria-label="Salón" value={d.salon} placeholder={autoSalon || "Salón"}
                  onChange={e => onChange({ ...d, salon: e.target.value })} />
              </div>
            </div>
          </details>
          </section>
        )}
      </div>
    </div>
  );
}

export default function CursandoView({
  malla, cursandoData, onSave, user, horarioData,
  notas, onSaveNotas,
}) {
  const [data, setData]   = useState(cursandoData || {});
  const [saved, setSaved] = useState(false);
  const [subView, setSubView] = useState("semestre");

  const isLocalEdit = useRef(false);
  const saveTimerRef = useRef(null);

  const horarioClases = horarioData?.clases || [];
  const materiaMap = useMemo(() => {
    const all = malla.flatMap(s => s.materias);
    return Object.fromEntries(all.map(m => [m.id, m]));
  }, [malla]);

  const materiasCursando = useMemo(() => {
    const manual = malla.flatMap(s => s.materias).filter(m => m.estado === "cursando");
    const manualIds = new Set(manual.map(m => m.id));
    const fromHorario = horarioClases
      .map(c => c.materiaId)
      .filter((id, i, arr) => arr.indexOf(id) === i)
      .filter(id => !manualIds.has(id) && materiaMap[id]);
    const horarioMaterias = fromHorario.map(id => materiaMap[id]);
    return [...manual, ...horarioMaterias];
  }, [malla, horarioClases, materiaMap]);
  const materiaColors = useMemo(() => buildColorMap(materiasCursando), [materiasCursando]);

  const getHorarioForMateria = (materiaId) => {
    return horarioClases.find(c => c.materiaId === materiaId);
  };

  const handleChange = (id, val) => {
    isLocalEdit.current = true;
    setData(prev => ({ ...prev, [id]: val }));
  };

  useEffect(() => {
    if (!isLocalEdit.current) return;
    isLocalEdit.current = false;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onSave(data);
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    }, 800);
    return () => window.clearTimeout(saveTimerRef.current);
  }, [data, onSave]);

  const ponderado = calcPonderado(materiasCursando, data);
  const borderRadius = user?.borderRadius ?? 12;
  const totalCreditos = materiasCursando.reduce((a, m) => a + m.creditos, 0);
  const totalPuntosMateria = materiasCursando.reduce((totales, materia) => {
    const puntos = calcPuntosMateria(data[materia.id]?.cortes || migrateCortes([]));
    if (puntos) {
      totales.obtenidos += puntos.obtenidos;
      totales.total += puntos.total;
    }
    return totales;
  }, { obtenidos: 0, total: 0 });

  return (
    <div className={styles.wrap}>
      <div className={styles.subNav}>
        <button
          className={`${styles.subNavBtn} ${subView === "semestre" ? styles.subNavActive : ""}`}
          onClick={() => setSubView("semestre")}
        >
          <IconSemester size={13} /> Semestre
        </button>
        <button
          className={`${styles.subNavBtn} ${subView === "notas" ? styles.subNavActive : ""}`}
          onClick={() => setSubView("notas")}
        >
          <IconGrades size={13} /> Notas Generales
        </button>
      </div>

      {subView === "notas" ? (
        <NotasView malla={malla} notas={notas} onSave={onSaveNotas} user={user} />
      ) : (
      <>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>Semestre actual</h2>
          <p className={styles.subtitle}>
            <strong>{materiasCursando.length}</strong> {materiasCursando.length === 1 ? "materia en curso" : "materias en curso"}
            {" · "}<strong>{totalCreditos}</strong> {totalCreditos === 1 ? "crédito" : "créditos"}
          </p>
        </div>
        <span className={styles.saveBtnDone} role="status">
          {saved && <><IconCheck size={14} /> Cambios guardados</>}
        </span>
      </header>

      {ponderado && (
        <section className={styles.ponderadoBanner} aria-label="Ponderado semestral">
          <div>
            <h3 className={styles.ponderadoLabel}>Ponderado semestral</h3>
            <p className={styles.ponderadoCoverage}>
              {ponderado.creditos === totalCreditos ? (
                <><IconCheck size={14} /> Ya cuentan todos tus créditos</>
              ) : (
                <>Incluye <strong>{ponderado.creditos} de {totalCreditos} créditos</strong> del semestre</>
              )}
            </p>
          </div>
          <div className={styles.ponderadoRight}>
            <span className={styles.ponderadoScore}>
              <strong className={styles.ponderadoVal} style={{ color: colorNota(ponderado.valor) }}>
                {pointsFormat.format(ponderado.valor)}
              </strong>{" "}
              <span className={styles.ponderadoMax}>de {NOTA_MAX} pts</span>
            </span>
            <span className={styles.ponderadoEquiv}>
              Equivale a <strong>{gradeScaleFormat.format(Number(ponderado.valor) / 100)} de 5,00</strong>
            </span>
          </div>
        </section>
      )}

      {materiasCursando.length === 0 && (
        <div className={styles.emptyState}>
           <span className={styles.emptyIcon}><IconSemester size={32} /></span>
          <p>No tienes materias en estado <strong>Cursando</strong>.</p>
          <p>Ve a la <strong>Malla</strong> y cambia el estado, o agrega clases en <strong>Horario</strong>.</p>
        </div>
      )}

      <div className={styles.cardsList}>
        {materiasCursando.map(mat => (
          <MateriaCard
            key={mat.id}
            materia={mat}
            materiaColor={materiaColors[mat.id]}
            data={data[mat.id]}
            onChange={val => handleChange(mat.id, val)}
            borderRadius={borderRadius}
            horarioClase={getHorarioForMateria(mat.id)}
          />
        ))}
      </div>

      {materiasCursando.length > 0 && (
        <div className={styles.resumenTable}>
          <h3 className={styles.resumenTitle}>Resumen de materias</h3>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Materia</th>
                  <th>Cr</th>
                  <th>Obtenida</th>
                  <th>Total materia</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {materiasCursando.map(m => {
                  const d = data[m.id];
                  const cortes = d?.cortes || migrateCortes([]);
                  const nf = calcNotaFinal(cortes);
                  const puntos = calcPuntosMateria(cortes);
                  const paso = nf !== null && Number(nf) >= NOTA_PASS;
                  return (
                    <tr key={m.id}>
                      <td>
                        <span className={styles.tableId}>{m.id}</span>
                        <span className={styles.tableNombre}>{m.nombre}</span>
                      </td>
                      <td className={styles.tableCenter}>{m.creditos}</td>
                      <td className={styles.tableCenter}>{puntos?.obtenidos.toFixed(1) ?? "—"}</td>
                      <td className={styles.tableCenter}>{puntos?.total.toFixed(1) ?? "—"}</td>
                      <td className={styles.tableCenter}>
                        {nf !== null
                          ? <span className={styles.tableBadge} style={{ color: paso ? APPROVED_GREEN : "#e07070", background: paso ? "rgba(0,138,58,0.1)" : "rgba(224,112,112,0.1)" }}>
                              {paso ? "Aprueba" : "Pierde"}
                            </span>
                          : <span className={styles.tableNone}>—</span>
                        }
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className={styles.tableTotal}>
                  <td>Total</td>
                  <td className={styles.tableCenter}>{totalCreditos}</td>
                  <td className={styles.tableCenter}>{totalPuntosMateria.obtenidos.toFixed(1)}</td>
                  <td className={styles.tableCenter}>{totalPuntosMateria.total.toFixed(1)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
