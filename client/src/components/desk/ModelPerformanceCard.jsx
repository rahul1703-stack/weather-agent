import { memo, useState } from 'react';
import {
  LuAward,
  LuChartNoAxesColumn,
  LuCircleCheck,
  LuInfo,
  LuLayers,
} from 'react-icons/lu';
import LiquidGlass from '../ui/LiquidGlass';

const CORE_SITES = new Set(['kochi', 'shimla', 'new_delhi', 'jaisalmer']);

function fmt(val, digits = 3) {
  return val != null && Number.isFinite(val) ? val.toFixed(digits) : '--';
}

/**
 * ModelPerformanceCard — Phase 4 evaluation summary & explainability section
 * rendered inside the Intelligence Dashboard (`Test 2025` vs `Validation 2024`,
 * Random Forest vs Logistic Regression vs Persistence, confusion matrix,
 * feature importance, 4-region benchmark, and reproducibility/limitations).
 */
const ModelPerformanceCard = memo(function ModelPerformanceCard({ metadata, isLoading, benchmark }) {
  const [splitKey, setSplitKey] = useState('test');
  const [showAllCities, setShowAllCities] = useState(false);

  const evaluation = metadata?.evaluation;
  if (isLoading) {
    return (
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          Loading model evaluation benchmarks and explainability metrics…
        </section>
      </LiquidGlass>
    );
  }

  if (!evaluation) return null;

  const split = evaluation.splits?.[splitKey] || evaluation.splits?.test;
  const rf = split?.models?.random_forest?.threshold_050;
  const rfTuned = split?.models?.random_forest?.threshold_val_f1;
  const lr = split?.models?.logistic_regression?.threshold_050;
  const lrTuned = split?.models?.logistic_regression?.threshold_val_f1;
  const pers = split?.baseline?.persistence;

  const rfFeatures = (evaluation.explainability?.random_forest_importance || []).slice(0, 7);
  const lrCoefs = new Map(
    (evaluation.explainability?.logistic_regression_coefficients || []).map((c) => [c.feature, c.coefficient])
  );
  const maxImp = Math.max(0.01, ...rfFeatures.map((f) => f.importance));

  const allCities = split?.city_wise || [];
  const coreCities = allCities.filter((c) => CORE_SITES.has(c.site));
  const displayedCities = showAllCities ? allCities : coreCities;

  return (
    <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-5" aria-label="Model performance and explainability">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <LuChartNoAxesColumn size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span>Model performance &amp; explainability</span>
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              Version {metadata.version} · {metadata.training_rows?.toLocaleString() || '--'} training rows (2020–2023 ERA5) · Seed {evaluation.seed}
            </p>
          </div>

          <div className="segmented-group" role="group" aria-label="Evaluation split">
            {['test', 'validation'].map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setSplitKey(key)}
                className={`segmented-item ${splitKey === key ? 'is-active' : ''}`}
              >
                {key === 'test' ? 'Test (2025)' : 'Validation (2024)'}
              </button>
            ))}
          </div>
        </div>

        {splitKey === 'test' && Number.isFinite(benchmark?.pr_auc) && Number.isFinite(benchmark?.brier_score) && (
          <div className="desk-subpanel p-3 text-xs flex flex-wrap justify-between gap-2">
            <span>Nearest training site · {benchmark.label} · 2025 test results</span>
            <span className="font-semibold tabular-nums">
              PR-AUC {benchmark.pr_auc.toFixed(3)} · Brier {benchmark.brier_score.toFixed(3)}
            </span>
          </div>
        )}

        {/* Model Comparison Metrics + Confusion Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 overflow-x-auto desk-subpanel p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
                Split evaluation ({split?.rows?.toLocaleString()} hours · {(split?.positive_rate * 100).toFixed(1)}% wet rate)
              </h3>
            </div>
            <table className="w-full text-xs text-left tabular-nums border-collapse">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--separator)', color: 'var(--text-tertiary)' }}>
                  <th className="py-2 pr-3 font-medium">Model (threshold)</th>
                  <th className="py-2 px-2 font-medium">PR-AUC</th>
                  <th className="py-2 px-2 font-medium">Brier</th>
                  <th className="py-2 px-2 font-medium">F1</th>
                  <th className="py-2 px-2 font-medium">Prec</th>
                  <th className="py-2 px-2 font-medium">Recall</th>
                  <th className="py-2 pl-2 font-medium">Acc</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Random Forest (0.50)', rf],
                  [`RF (val-F1 @ ${fmt(rfTuned?.threshold, 3)})`, rfTuned],
                  ['Logistic Reg. (0.50)', lr],
                  [`LR (val-F1 @ ${fmt(lrTuned?.threshold, 3)})`, lrTuned],
                  ['Persistence (6h)', pers],
                ].map(([label, m], idx) => (
                  <tr
                    key={label}
                    className={idx < 4 ? 'border-b' : ''}
                    style={{ borderColor: 'var(--separator-light)' }}
                  >
                    <td className="py-2 pr-3 font-medium">{label}</td>
                    <td className="py-2 px-2 font-semibold" style={{ color: 'var(--accent)' }}>{fmt(m?.pr_auc)}</td>
                    <td className="py-2 px-2">{fmt(m?.brier_score, 4)}</td>
                    <td className="py-2 px-2 font-semibold">{fmt(m?.f1)}</td>
                    <td className="py-2 px-2">{fmt(m?.precision)}</td>
                    <td className="py-2 px-2">{fmt(m?.recall)}</td>
                    <td className="py-2 pl-2">{fmt(m?.accuracy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {rf?.confusion_matrix && (
              <div className="mt-3 pt-3 border-t flex flex-wrap items-center gap-3 text-[11px] tabular-nums" style={{ borderColor: 'var(--separator-light)', color: 'var(--text-secondary)' }}>
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>RF Confusion Matrix (0.50):</span>
                <span>TN {rf.confusion_matrix.tn.toLocaleString()}</span>
                <span>FP {rf.confusion_matrix.fp.toLocaleString()}</span>
                <span>FN {rf.confusion_matrix.fn.toLocaleString()}</span>
                <span>TP {rf.confusion_matrix.tp.toLocaleString()}</span>
              </div>
            )}
          </div>

          {/* Feature Importance Drivers */}
          <div className="lg:col-span-5 desk-subpanel p-4 flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
              <LuLayers size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span>Top causal drivers (RF share &amp; LR direction)</span>
            </h3>
            {rfFeatures.map((item) => {
              const coef = lrCoefs.get(item.feature);
              const pct = Math.round((item.importance / maxImp) * 100);
              return (
                <div key={item.feature} className="flex flex-col gap-1 text-xs">
                  <div className="flex justify-between gap-2 tabular-nums">
                    <span className="font-medium truncate">{item.feature}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {(item.importance * 100).toFixed(1)}%
                      {coef != null ? ` (${coef >= 0 ? '+' : ''}${coef.toFixed(2)})` : ''}
                    </span>
                  </div>
                  <div className="range-track">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Regional 4-City Performance + All 36 Stations Toggle */}
        {coreCities.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                <LuAward size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span>City-wise evaluation ({showAllCities ? `All ${allCities.length} stations` : '4 core regional profiles'})</span>
              </h3>
              {allCities.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllCities((v) => !v)}
                  className="text-xs font-medium underline bg-transparent border-0 cursor-pointer p-0"
                  style={{ color: 'var(--accent)' }}
                >
                  {showAllCities ? 'Show 4 core cities' : `Show all ${allCities.length} cities`}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {displayedCities.map((city) => (
                <div key={city.site} className="desk-subpanel p-3.5 flex flex-col gap-1.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{city.label}</span>
                    <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                      {(city.positive_rate * 100).toFixed(1)}% wet
                    </span>
                  </div>
                  <div className="flex justify-between gap-2" style={{ color: 'var(--text-secondary)' }}>
                    <span>RF PR-AUC</span>
                    <span className="font-semibold" style={{ color: 'var(--accent)' }}>{fmt(city.random_forest?.pr_auc)}</span>
                  </div>
                  <div className="flex justify-between gap-2" style={{ color: 'var(--text-secondary)' }}>
                    <span>RF Brier / F1</span>
                    <span className="font-semibold">{fmt(city.random_forest?.brier_score, 3)} / {fmt(city.random_forest?.f1)}</span>
                  </div>
                  <div className="flex justify-between gap-2" style={{ color: 'var(--text-tertiary)' }}>
                    <span>LR / Pers. F1</span>
                    <span>{fmt(city.logistic_regression?.f1)} / {fmt(city.persistence?.f1)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reproducibility & Explicit Model Limitations */}
        {Array.isArray(evaluation.limitations) && evaluation.limitations.length > 0 && (
          <details className="desk-subpanel px-4 py-3 text-xs">
            <summary className="font-semibold cursor-pointer flex items-center gap-2">
              <LuInfo size={14} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span>Model scope, limitations &amp; reproducibility notes</span>
            </summary>
            <ul className="mt-2.5 flex flex-col gap-1.5 pl-4 list-disc leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {evaluation.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
            <div className="mt-3 pt-2.5 border-t flex items-center gap-2 text-[11px]" style={{ borderColor: 'var(--separator-light)', color: 'var(--text-tertiary)' }}>
              <LuCircleCheck size={13} style={{ color: 'var(--accent-green)' }} aria-hidden="true" />
              <span>
                Metadata source: {metadata.source === 'node' ? 'Node ML and evaluation.json' : metadata.source === 'fastapi' ? 'Live FastAPI /metadata' : 'Verified offline evaluation.json'} · Chronological split 2020–2023 train / 2024 val / 2025 test
              </span>
            </div>
          </details>
        )}
      </section>
    </LiquidGlass>
  );
});

export default ModelPerformanceCard;
